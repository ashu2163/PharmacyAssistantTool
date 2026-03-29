import type { InventoryItem } from "@prisma/client";
import {
  extractMedicineHint,
  findBestInventoryMatch,
} from "./whatsapp-reply";

type Inv = Pick<
  InventoryItem,
  "id" | "name" | "quantity" | "prescriptionRequired"
>;

const QTY_RE =
  /(\d+)\s*(strip|strips|tablet|tablets|bottle|bottles|pack|packs|capsule|capsules|goli)\b/i;

function singularUnit(u: string): string {
  const x = u.toLowerCase();
  if (x === "strips") return "strip";
  if (x === "tablets") return "tablet";
  if (x === "bottles") return "bottle";
  if (x === "packs") return "pack";
  if (x === "capsules") return "capsule";
  return x;
}

export function parseRequestedAmountFromText(text: string): {
  amount: number;
  unit: string;
} | null {
  const m = text.match(QTY_RE);
  if (!m) return null;
  const amount = Number.parseInt(m[1], 10);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return { amount, unit: singularUnit(m[2]) };
}

/** True when the assistant text clearly claims unavailability (avoid bare "nathi" — too broad). */
export function replyClaimsUnavailability(text: string): boolean {
  const r = text.toLowerCase();
  if (/\bnot\s+available\b/.test(r)) return true;
  if (/\bout\s+of\s+stock\b/.test(r)) return true;
  if (/\bdon'?t\s+have\b/.test(r)) return true;
  if (/available\s+nathi/.test(r)) return true;
  if (/\bmalse\s+nathi\b/.test(r)) return true;
  if (/\d+\s*strip\s*ma\s*available\s*nathi/.test(r)) return true;
  return false;
}

function buildInStockReply(
  customerText: string,
  productName: string,
  requested: number,
  unit: string,
  prescriptionRequired: boolean,
): string {
  const u = unit || "strip";
  const gu =
    /\b(che|malse|joi\s+aa\s+che|ketli|sanje|vage|tame|hu\s|ame\s|shu|nathi\s+kai)\b/i.test(
      customerText,
    );
  const hi =
    /\b(kya|hai|chahiye|milega|aap|mujhe|nahi|milegi)\b/i.test(customerText);

  const rx = prescriptionRequired
    ? gu
      ? " Doctor / Rx prescription jaruri rahe — pharmacist verify karse."
      : hi
        ? " Doctor ki prescription zaroor ho sakti hai — pharmacist confirm karenge."
        : " A valid prescription may be required — our pharmacist will verify."
    : "";

  if (gu) {
    return `Ha, ${productName} ni ${requested} ${u} mali jase.${rx} Ghar delivery joiye ke store pickup?`;
  }
  if (hi) {
    return `Haan, ${productName} ki ${requested} ${u} mil jayengi.${rx} Delivery ya store pickup?`;
  }
  return `Yes — we can supply ${requested} ${u}(s) of ${productName}.${rx} Home delivery or store pickup?`;
}

/**
 * If inventory proves the requested qty is fulfilable but the model still said "not available",
 * replace with a deterministic customer-facing reply (same idea as the fuzzy rule engine).
 */
export function correctAiReplyIfStockAllows(
  customerText: string,
  reply: string,
  inventory: Inv[],
  quantityAmount: number | null,
  quantityUnit: string | null,
  extractedMedicines?: string[],
): string {
  const fromText = parseRequestedAmountFromText(customerText);
  const requested =
    quantityAmount != null && quantityAmount > 0
      ? quantityAmount
      : (fromText?.amount ?? null);
  const unit =
    (quantityUnit?.trim() && singularUnit(quantityUnit)) ||
    fromText?.unit ||
    "strip";

  if (requested == null || requested <= 0) return reply;

  const hints = new Set<string>();
  for (const m of extractedMedicines ?? []) {
    const t = m.trim();
    if (t.length >= 2) hints.add(t);
  }
  const hint = extractMedicineHint(customerText);
  if (hint.length >= 2) hints.add(hint);

  let match: Inv | null = null;
  for (const q of hints) {
    const m = findBestInventoryMatch(q, inventory);
    if (m) {
      match = m;
      break;
    }
  }

  if (!match || match.quantity <= 0 || match.quantity < requested) return reply;
  if (!replyClaimsUnavailability(reply)) return reply;

  console.warn(
    `[ai-pharmacy] Corrected availability reply: "${match.name}" stock=${match.quantity} >= requested=${requested}`,
  );
  return buildInStockReply(
    customerText,
    match.name,
    requested,
    unit,
    match.prescriptionRequired,
  );
}
