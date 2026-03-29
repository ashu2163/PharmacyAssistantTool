import type { InventoryItem } from "@prisma/client";
import { expandAbbreviation } from "./abbreviations";

export type Intent =
  | "GREETING"
  | "AVAILABILITY"
  | "ORDER"
  | "QUESTION"
  | "UNKNOWN"
  | "PRESCRIPTION"
  | "FULFILLMENT";

const GREETING_RE =
  /^(hi|hello|hey|namaste|good\s*(morning|afternoon|evening)|hola)\b/i;
const AVAILABILITY_RE =
  /\b(do you have|have you got|is .+ available|stock of|available\??|do u have)\b/i;
const ORDER_RE =
  /\b(order|place order|need|want to buy|send me|deliver|qty|quantity)\b/i;

export function detectIntent(text: string): Intent {
  const t = text.trim();
  if (!t) return "UNKNOWN";
  if (GREETING_RE.test(t) && t.length < 80) return "GREETING";
  if (AVAILABILITY_RE.test(t)) return "AVAILABILITY";
  if (ORDER_RE.test(t)) return "ORDER";
  if (t.includes("?")) return "QUESTION";
  if (t.split(/\s+/).length <= 4) return "AVAILABILITY";
  return "UNKNOWN";
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/\s+/g, " ").trim();
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array(n + 1).fill(0),
  );
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
    }
  }
  return dp[m][n];
}

export function fuzzyScore(query: string, target: string): number {
  const q = normalize(query);
  const t = normalize(target);
  if (!q.length) return 0;
  if (t.includes(q)) return 1;
  const words = t.split(/\s+/);
  for (const w of words) {
    if (w.startsWith(q) || q.startsWith(w)) return 0.92;
    if (levenshtein(q, w) <= 1 && q.length >= 3) return 0.88;
  }
  if (levenshtein(q, t) <= 2 && q.length >= 4) return 0.85;
  return 0;
}

export function findBestInventoryMatch(
  query: string,
  items: Pick<InventoryItem, "id" | "name" | "quantity" | "prescriptionRequired">[],
): (typeof items)[0] | null {
  const expanded = expandAbbreviation(query);
  const candidates = [query, expanded].filter(Boolean);
  let best: (typeof items)[0] | null = null;
  let bestScore = 0;
  for (const item of items) {
    for (const c of candidates) {
      const s = fuzzyScore(c, item.name);
      if (s > bestScore) {
        bestScore = s;
        best = item;
      }
    }
  }
  return bestScore >= 0.85 ? best : null;
}

export function extractMedicineHint(text: string): string {
  let t = text.trim();
  t = t.replace(AVAILABILITY_RE, " ");
  t = t.replace(/\?/g, " ");
  t = t.replace(/\b(the|a|an|some|any)\b/gi, " ");
  return t.replace(/\s+/g, " ").trim();
}

export function buildReply(input: {
  customerText: string;
  inventory: Pick<
    InventoryItem,
    "id" | "name" | "quantity" | "prescriptionRequired"
  >[];
}): { intent: Intent; reply: string } {
  const intent = detectIntent(input.customerText);
  const hint = extractMedicineHint(input.customerText);

  if (intent === "GREETING") {
    return {
      intent,
      reply:
        "Hello! Please send your prescription or the medicine name. We will confirm availability shortly.",
    };
  }

  if (intent === "ORDER") {
    return {
      intent,
      reply:
        "Thanks — we’ve noted your request. Please share a clear prescription image or exact medicine names and quantities. A pharmacist will confirm before anything is finalized.",
    };
  }

  if (intent === "QUESTION" && !hint) {
    return {
      intent,
      reply:
        "We’re here to help. For medicines, please send the name or a prescription photo so we can check stock.",
    };
  }

  if (hint.length >= 2) {
    const match = findBestInventoryMatch(hint, input.inventory);
    if (match) {
      if (match.quantity <= 0) {
        return {
          intent: intent === "UNKNOWN" ? "AVAILABILITY" : intent,
          reply: `We don’t have “${match.name}” in stock right now.`,
        };
      }
      if (match.prescriptionRequired) {
        return {
          intent: intent === "UNKNOWN" ? "AVAILABILITY" : intent,
          reply: `“${match.name}” may require a valid prescription. Please send a prescription image — a pharmacist will review before confirming.`,
        };
      }
      return {
        intent: intent === "UNKNOWN" ? "AVAILABILITY" : intent,
        reply: `Yes — “${match.name}” is available.`,
      };
    }
    return {
      intent: intent === "UNKNOWN" ? "AVAILABILITY" : intent,
      reply:
        "We couldn’t match that to our catalog from this message. Please send the exact medicine name or a prescription photo.",
    };
  }

  return {
    intent,
    reply:
      "Please send your prescription or medicine name. We will confirm shortly.",
  };
}
