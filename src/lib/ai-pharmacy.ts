import dns from "node:dns";
import https from "node:https";
import OpenAI from "openai";
import type {
  ChatCompletionMessage,
  ChatCompletionMessageParam,
} from "openai/resources/chat/completions.js";
import type { InventoryItem } from "@prisma/client";
import type { ChatTurn } from "./chat-history";
import type { OrderLineSnapshot } from "./order-types";
import {
  applyQuantityHonestyGuard,
  scrubPrematureFulfillmentInReply,
} from "./reply-honesty-guard";
import { correctAiReplyIfStockAllows } from "./stock-reply-guard";
import { buildReply, extractMedicineHint, findBestInventoryMatch } from "./whatsapp-reply";

export type { OrderLineSnapshot } from "./order-types";

/** Prefer IPv4 first — avoids some "Connection error" cases when IPv6 routes poorly. */
dns.setDefaultResultOrder("ipv4first");

function describeFetchError(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  const parts: string[] = [err.message];
  let c: unknown = err.cause;
  let depth = 0;
  while (c != null && depth < 5) {
    if (c instanceof Error) {
      parts.push(c.message);
      c = c.cause;
    } else {
      parts.push(String(c));
      break;
    }
    depth++;
  }
  return parts.join(" | ");
}

function connectionTroubleshootingHint(detail: string): string {
  const m = detail.toLowerCase();
  if (
    m.includes("certificate") ||
    m.includes("unable to verify") ||
    m.includes("self signed") ||
    m.includes("ssl") ||
    m.includes("tls")
  ) {
    return " (TLS: set NODE_EXTRA_CA_CERTS to your org root CA, or add OPENAI_TLS_INSECURE=true to .env for dev — disables cert check for OpenAI requests only.)";
  }
  if (
    m.includes("connection") ||
    m.includes("econnrefused") ||
    m.includes("etimedout") ||
    m.includes("enotfound") ||
    m.includes("fetch failed")
  ) {
    return " (Network: try another Wi‑Fi, turn VPN off, or allow outbound HTTPS to api.openai.com. Test: curl -I https://api.openai.com)";
  }
  return "";
}

export type AiReplyResult = {
  reply: string;
  intent: string;
  extractedMedicines?: string[];
  fulfillmentPreference?: "DELIVERY" | "PICKUP" | null;
  /** True if customer clearly stated how much they want (number + unit or clear context). */
  quantityMentioned?: boolean;
  quantityAmount?: number | null;
  quantityUnit?: string | null;
  /** Full cart for store order sync (from model); null/omit if not ordering yet. */
  orderLinesSnapshot?: OrderLineSnapshot[] | null;
  usedAi: boolean;
  /** Set when OpenAI was configured but the request failed (for debugging). */
  aiError?: string;
};

const OPENAI_TIMEOUT_MS = Number.parseInt(process.env.OPENAI_TIMEOUT_MS ?? "120000", 10);

/** Default 1024 — JSON + orderLinesSnapshot + multilingual copy; cap raised to 4096 for long threads. */
const OPENAI_MAX_OUTPUT_TOKENS_RAW = Number.parseInt(
  process.env.OPENAI_MAX_OUTPUT_TOKENS ?? "1024",
  10,
);
const OPENAI_MAX_OUTPUT_TOKENS = Number.isFinite(OPENAI_MAX_OUTPUT_TOKENS_RAW)
  ? Math.min(Math.max(OPENAI_MAX_OUTPUT_TOKENS_RAW, 256), 4096)
  : 1024;

/**
 * Reasoning models (o1, o3, …) burn max_completion_tokens on hidden reasoning → often empty
 * message.content with json_object. This chat endpoint needs a plain chat model.
 */
function resolvePharmacyChatModel(): string {
  const raw = (process.env.OPENAI_MODEL ?? "gpt-4o-mini").trim();
  if (/^o[0-9]/i.test(raw)) {
    const fb = (process.env.OPENAI_CHAT_FALLBACK_MODEL ?? "gpt-4o-mini").trim();
    console.warn(
      `[ai-pharmacy] OPENAI_MODEL="${raw}" is a reasoning model (hidden reasoning tokens). Using "${fb}" for JSON chat — set OPENAI_MODEL=${fb} for predictable, low-cost replies.`,
    );
    return fb;
  }
  return raw;
}

function visionDetail(): "low" | "high" {
  return process.env.OPENAI_VISION_DETAIL?.toLowerCase() === "high"
    ? "high"
    : "low";
}

/** Shorter prompt = lower input cost. Keys: n=name, q=stock qty, p=1 if Rx required. */
function inventoryPayload(
  items: Pick<InventoryItem, "name" | "quantity" | "prescriptionRequired">[],
) {
  return items.map((i) => ({
    n: i.name,
    q: i.quantity,
    p: i.prescriptionRequired ? 1 : 0,
  }));
}

/** Cap each stored turn — keeps prompt smaller so JSON mode can finish. */
const MAX_HISTORY_CHARS_PER_TURN = 1200;

/**
 * Corporate SSL inspection breaks Node's default CA chain. OpenAI's SDK accepts `httpAgent`;
 * use a dev-only HTTPS agent that skips verification (OpenAI host only — not global).
 */
function createOpenAiHttpsAgent(): https.Agent | undefined {
  if (process.env.OPENAI_TLS_INSECURE !== "true") {
    return undefined;
  }
  console.warn(
    "[ai-pharmacy] OPENAI_TLS_INSECURE=true — TLS verification disabled for OpenAI API client only. Use NODE_EXTRA_CA_CERTS in production.",
  );
  return new https.Agent({ rejectUnauthorized: false });
}

/** Tight prompt: fewer input tokens; same rules (voice, stock math, privacy, cart snapshot). */
const SYSTEM_PROMPT = `Pharmacy WhatsApp Assistant (India)
Reply strictly as a JSON object. No markdown, no code fences.

1. LANGUAGE & TONE
Mirror customer language: English / Hindi (Latin) / Gujarati (Latin)
Use ONE language per reply (no mixing)
Tone: short, warm, natural
Speak as store (“we” / “ame”)
Keep reply concise (30-60 words)

2. CONTEXT & HISTORY
Use prior conversation context
Do NOT re-ask:
quantity
fulfillment (pickup/delivery)
time
if already provided
Add-ons (“also add”, “sathe”, “pan”) = same order
inherit fulfillment
only confirm new items

3. INTENT DETECTION
Classify into:
GREETING | AVAILABILITY | ORDER | PRESCRIPTION | FULFILLMENT | QUESTION | UNKNOWN

4. MEDICINE & QUANTITY EXTRACTION
4.1 Medicine Matching
Match customer input to inventory n (name)
Prefer exact or close match
If multiple possible matches → ask clarification
If no match → ask for exact name or prescription
4.2 Quantity Handling
Parse units: strip, tablet, bottle, pack, goli, etc.
If THIS message has NO number+unit: quantityMentioned=false, quantityAmount=null, orderLinesSnapshot=null — reply asks how much OR says "available" without any count. NEVER guess or borrow a quantity from older assistant lines or other customers.
Reuse quantity only when the customer's own previous user message in this thread already stated it for the same request.
4.3 Multiple Medicines
Support multiple medicines in one message
Process each independently

5. INVENTORY LOGIC
Input format: [{n, q, p}]
n = medicine name
q = available quantity
p = 1 if prescription required, else 0
5.1 Availability Rules
Let requested quantity = N
If q ≥ N > 0 → Available
Confirm ONLY requested quantity (do NOT reveal total q)
If 0 < q < N → Partial
Inform available quantity q
If q = 0 → Out of stock
NEVER say unavailable if q ≥ N
5.2 Unknown Medicine
Ask for exact name or prescription image

6. PRESCRIPTION (Rx) COMPLIANCE
If p = 1:
If prescription NOT provided:
→ Ask for prescription BEFORE confirming order
Do NOT proceed without it
For prescription images:
Extract visible medicines
Present as draft
Pharmacist will verify

7. FULFILLMENT LOGIC
7.1 If fulfillment NOT known
Confirm availability only, then ONE question: delivery OR pickup.
Do NOT say store pickup / delivery / evening / “ready rakhishu” / timing until they chose — never ask “delivery ke pickup?” in the same reply after promising one mode.
7.2 If fulfillment IS known
Confirm availability
Restate chosen mode
Do NOT ask again
7.3 Fulfillment Value
null (unknown)
PICKUP
DELIVERY

8. ORDER CREATION
Build order only when:
medicine + quantity are clear
Merge with previous items in conversation

9. RESPONSE RULES
Be clear and natural
Avoid repetition
Ask only necessary questions
Do NOT hallucinate medicines or stock

10. OUTPUT FORMAT
Return ONLY:
{
"reply": "string",
"intent": "GREETING|AVAILABILITY|ORDER|PRESCRIPTION|FULFILLMENT|QUESTION|UNKNOWN",
"extractedMedicines": [],
"fulfillmentPreference": null | "DELIVERY" | "PICKUP",
"quantityMentioned": false,
"quantityAmount": null,
"quantityUnit": null,
"orderLinesSnapshot": null | [
{"medicine": "string", "quantity": number}
]
}`;

type VisionPart =
  | { type: "text"; text: string }
  | {
      type: "image_url";
      image_url: { url: string; detail?: "high" | "low" | "auto" };
    };

/** Strip markdown fences if the model wraps JSON. */
function extractJsonObjectString(raw: string): string {
  const t = raw.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)```/m.exec(t);
  if (fenced) return fenced[1].trim();
  return t;
}

function parseAiJson(raw: string): {
  reply: string;
  intent: string;
  extractedMedicines?: string[];
  fulfillmentPreference: "DELIVERY" | "PICKUP" | null;
  quantityMentioned: boolean;
  quantityAmount: number | null;
  quantityUnit: string | null;
  orderLinesSnapshot: OrderLineSnapshot[] | null;
} {
  const extracted = extractJsonObjectString(raw);
  if (!extracted) {
    throw new Error("Model returned empty content (cannot parse JSON)");
  }
  let parsed: {
    reply?: string;
    intent?: string;
    extractedMedicines?: string[];
    fulfillmentPreference?: string | null;
    quantityMentioned?: boolean;
    quantityAmount?: number | null;
    quantityUnit?: string | null;
    orderLinesSnapshot?: unknown;
  };
  try {
    parsed = JSON.parse(extracted) as typeof parsed;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const preview =
      extracted.length > 280 ? `${extracted.slice(0, 280)}…` : extracted;
    throw new Error(
      `Model JSON invalid (${msg}). Often: truncated reply — increase OPENAI_MAX_OUTPUT_TOKENS or shorten chat history. Snippet: ${preview}`,
    );
  }
  const reply = typeof parsed.reply === "string" ? parsed.reply.trim() : "";
  if (!reply) throw new Error("missing reply");

  let fulfillmentPreference: "DELIVERY" | "PICKUP" | null = null;
  if (
    parsed.fulfillmentPreference === "DELIVERY" ||
    parsed.fulfillmentPreference === "PICKUP"
  ) {
    fulfillmentPreference = parsed.fulfillmentPreference;
  }

  const quantityMentioned = parsed.quantityMentioned === true;
  let quantityAmount: number | null = null;
  if (
    typeof parsed.quantityAmount === "number" &&
    Number.isFinite(parsed.quantityAmount)
  ) {
    quantityAmount = parsed.quantityAmount;
  }
  const quantityUnit =
    typeof parsed.quantityUnit === "string" && parsed.quantityUnit.trim()
      ? parsed.quantityUnit.trim()
      : null;

  let orderLinesSnapshot: OrderLineSnapshot[] | null = null;
  if (Array.isArray(parsed.orderLinesSnapshot)) {
    const rows: OrderLineSnapshot[] = [];
    for (const row of parsed.orderLinesSnapshot) {
      if (!row || typeof row !== "object") continue;
      const r = row as Record<string, unknown>;
      const medicine =
        typeof r.medicine === "string" && r.medicine.trim() ? r.medicine.trim() : "";
      const quantity =
        typeof r.quantity === "number" && Number.isFinite(r.quantity)
          ? Math.max(1, Math.floor(r.quantity))
          : typeof r.quantity === "string" && /^\d+$/.test(r.quantity)
            ? Math.max(1, parseInt(r.quantity, 10))
            : 0;
      if (medicine && quantity > 0) rows.push({ medicine, quantity });
    }
    orderLinesSnapshot = rows.length ? rows : null;
  } else if (parsed.orderLinesSnapshot === null) {
    orderLinesSnapshot = null;
  }

  return {
    reply,
    intent: typeof parsed.intent === "string" ? parsed.intent : "UNKNOWN",
    extractedMedicines: Array.isArray(parsed.extractedMedicines)
      ? parsed.extractedMedicines.filter((x) => typeof x === "string")
      : undefined,
    fulfillmentPreference,
    quantityMentioned,
    quantityAmount,
    quantityUnit,
    orderLinesSnapshot,
  };
}

function clipHistoryTurn(content: string): string {
  if (content.length <= MAX_HISTORY_CHARS_PER_TURN) return content;
  return `${content.slice(0, MAX_HISTORY_CHARS_PER_TURN)}…`;
}

function assistantVisibleText(msg: ChatCompletionMessage | undefined): string {
  if (!msg) return "";
  const c = msg.content as unknown;
  if (typeof c === "string" && c.length > 0) return c;
  if (Array.isArray(c)) {
    const joined = c
      .map((part) => {
        if (part && typeof part === "object" && "type" in part) {
          const p = part as { type?: string; text?: string };
          if (p.type === "text" && typeof p.text === "string") return p.text;
        }
        return "";
      })
      .join("");
    if (joined.length > 0) return joined;
  }
  if (msg.refusal?.trim()) {
    throw new Error(`Model refused: ${msg.refusal.trim().slice(0, 280)}`);
  }
  return typeof c === "string" ? c : "";
}

export async function resolvePharmacyReply(input: {
  customerText: string;
  imageUrl?: string | null;
  imageBase64?: string | null;
  imageMimeType?: string | null;
  /** Prior turns (oldest first). Enables multi-turn memory so quantity is not re-asked. */
  priorTurns?: ChatTurn[];
  inventory: Pick<
    InventoryItem,
    "id" | "name" | "quantity" | "prescriptionRequired"
  >[];
}): Promise<AiReplyResult> {
  const text = input.customerText.trim();
  const hasImage = Boolean(
    (input.imageUrl && input.imageUrl.trim()) ||
      (input.imageBase64 && input.imageBase64.trim()),
  );

  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    if (hasImage) {
      return {
        reply:
          "Prescription images need the AI service. Set OPENAI_API_KEY in .env, or type medicine names in text.",
        intent: "PRESCRIPTION",
        usedAi: false,
      };
    }
    const { intent, reply } = buildReply({
      customerText: text,
      inventory: input.inventory,
    });
    return { reply, intent, usedAi: false };
  }

  const openAiHttpsAgent = createOpenAiHttpsAgent();
  const openaiMaxRetries = Number.parseInt(process.env.OPENAI_MAX_RETRIES ?? "1", 10);
  const openai = new OpenAI({
    apiKey,
    timeout: Number.isFinite(OPENAI_TIMEOUT_MS) ? OPENAI_TIMEOUT_MS : 120_000,
    maxRetries: Number.isFinite(openaiMaxRetries)
      ? Math.min(Math.max(openaiMaxRetries, 0), 3)
      : 1,
    ...(openAiHttpsAgent ? { httpAgent: openAiHttpsAgent } : {}),
  });

  const chatModel = resolvePharmacyChatModel();
  const invCompact = inventoryPayload(input.inventory);

  const systemWithInventory = `${SYSTEM_PROMPT}

Current inventory (compact JSON — refresh every message):
${JSON.stringify(invCompact)}`;

  const priorTurns = input.priorTurns ?? [];

  const userParts: VisionPart[] = [];
  const messageForModel =
    text ||
    (hasImage
      ? "[Customer sent an image — prescription or photo. Analyze it.]"
      : "");

  userParts.push({
    type: "text",
    text: `Customer message:\n${messageForModel}`,
  });

  const imgDetail = visionDetail();
  if (input.imageUrl?.trim()) {
    userParts.push({
      type: "image_url",
      image_url: { url: input.imageUrl.trim(), detail: imgDetail },
    });
  } else if (input.imageBase64?.trim()) {
    const mime = input.imageMimeType?.trim() || "image/jpeg";
    const b64 = input.imageBase64.replace(/^data:image\/\w+;base64,/, "").trim();
    userParts.push({
      type: "image_url",
      image_url: {
        url: `data:${mime};base64,${b64}`,
        detail: imgDetail,
      },
    });
  }

  const historyMessages: ChatCompletionMessageParam[] = priorTurns.map((t) => ({
    role: t.role,
    content: clipHistoryTurn(t.content),
  }));

  const currentUserMessage: ChatCompletionMessageParam = hasImage
    ? { role: "user", content: userParts }
    : {
        role: "user",
        content: messageForModel || "(empty message)",
      };

  const messages: ChatCompletionMessageParam[] = [
    { role: "system", content: systemWithInventory },
    ...historyMessages,
    currentUserMessage,
  ];

  const maxOut = OPENAI_MAX_OUTPUT_TOKENS;

  try {
    async function completeOnce(
      maxTok: number,
      opts?: {
        msgs?: ChatCompletionMessageParam[];
        temperature?: number;
      },
    ) {
      return openai.chat.completions.create({
        model: chatModel,
        messages: opts?.msgs ?? messages,
        response_format: { type: "json_object" },
        temperature: opts?.temperature ?? 0.35,
        max_completion_tokens: maxTok,
      });
    }

    let completion = await completeOnce(maxOut);
    let choice = completion.choices[0];
    let raw = assistantVisibleText(choice?.message);
    let finishReason = choice?.finish_reason;
    let usage = completion.usage;
    let reasoningTok = usage?.completion_tokens_details?.reasoning_tokens;

    function emptyLengthNoReasoning(): boolean {
      return (
        !raw.trim() &&
        finishReason === "length" &&
        (reasoningTok == null || reasoningTok === 0)
      );
    }

    if (emptyLengthNoReasoning()) {
      let lastCap = maxOut;
      for (const tok of [2048, 4096] as const) {
        if (tok <= lastCap) continue;
        lastCap = tok;
        console.warn(
          `[ai-pharmacy] no visible JSON at max_completion_tokens=${maxOut}; retry with ${tok}`,
        );
        completion = await completeOnce(tok, { temperature: 0.2 });
        choice = completion.choices[0];
        raw = assistantVisibleText(choice?.message);
        finishReason = choice?.finish_reason;
        usage = completion.usage;
        reasoningTok = usage?.completion_tokens_details?.reasoning_tokens;
        if (raw.trim()) break;
        if (!emptyLengthNoReasoning()) break;
      }
    }

    if (
      !raw.trim() &&
      (reasoningTok == null || reasoningTok === 0) &&
      historyMessages.length > 8
    ) {
      const slimMessages: ChatCompletionMessageParam[] = [
        { role: "system", content: systemWithInventory },
        ...historyMessages.slice(-10),
        currentUserMessage,
      ];
      console.warn(
        "[ai-pharmacy] slim history (last 10 turns) + max_completion_tokens=2048",
      );
      completion = await completeOnce(2048, {
        msgs: slimMessages,
        temperature: 0.15,
      });
      choice = completion.choices[0];
      raw = assistantVisibleText(choice?.message);
      finishReason = choice?.finish_reason;
      usage = completion.usage;
      reasoningTok = usage?.completion_tokens_details?.reasoning_tokens;
    }

    if (!raw?.trim()) {
      const usageHint =
        usage != null
          ? ` (usage: prompt_tokens=${usage.prompt_tokens}, completion_tokens=${usage.completion_tokens}${reasoningTok != null ? `, reasoning_tokens=${reasoningTok}` : ""})`
          : "";
      console.warn(
        `[ai-pharmacy] empty assistant content; finish_reason=${String(finishReason)}${usageHint}`,
      );
      throw new Error(
        finishReason === "length"
          ? reasoningTok != null && reasoningTok > 0
            ? `model spent completion budget on reasoning (${reasoningTok} tokens) with no visible JSON — use OPENAI_MODEL=gpt-4o-mini${usageHint}`
            : `hit output token limit with no usable JSON — set OPENAI_MAX_OUTPUT_TOKENS=2048 in .env and/or CHAT_HISTORY_MAX_MESSAGES=12${usageHint}`
          : "empty model content",
      );
    }
    if (finishReason === "length") {
      console.warn(
        "[ai-pharmacy] finish_reason=length — reply may be truncated; JSON parse can fail",
      );
    }

    const out = parseAiJson(raw);
    let reply = correctAiReplyIfStockAllows(
      text,
      out.reply,
      input.inventory,
      out.quantityAmount,
      out.quantityUnit,
      out.extractedMedicines,
    );
    const honest = applyQuantityHonestyGuard({
      customerText: text,
      priorTurns: input.priorTurns ?? [],
      reply,
      extractedMedicines: out.extractedMedicines,
      quantityMentioned: out.quantityMentioned,
      quantityAmount: out.quantityAmount,
      quantityUnit: out.quantityUnit,
      orderLinesSnapshot: out.orderLinesSnapshot ?? null,
      inventory: input.inventory,
    });
    reply = honest.reply;
    const medLabel =
      findBestInventoryMatch(extractMedicineHint(text), input.inventory)?.name ??
      out.extractedMedicines?.[0]?.trim() ??
      "aa dava";
    reply = scrubPrematureFulfillmentInReply(
      reply,
      out.fulfillmentPreference,
      medLabel,
    );
    return {
      reply,
      intent: out.intent,
      extractedMedicines: out.extractedMedicines,
      fulfillmentPreference: out.fulfillmentPreference,
      quantityMentioned: honest.quantityMentioned,
      quantityAmount: honest.quantityAmount,
      quantityUnit: honest.quantityUnit,
      orderLinesSnapshot: honest.orderLinesSnapshot,
      usedAi: true,
    };
  } catch (err) {
    const detail = describeFetchError(err);
    const message = detail + connectionTroubleshootingHint(detail);
    console.error("[ai-pharmacy] OpenAI request failed:", detail);

    if (hasImage) {
      return {
        reply:
          "Sorry — we could not read that image right now. Please try again or type the medicine names.",
        intent: "PRESCRIPTION",
        usedAi: false,
        aiError: message,
      };
    }
    const { intent, reply } = buildReply({
      customerText: text || "hello",
      inventory: input.inventory,
    });
    return { reply, intent, usedAi: false, aiError: message };
  }
}
