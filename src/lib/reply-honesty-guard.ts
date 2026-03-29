import type { InventoryItem } from "@prisma/client";
import type { ChatTurn } from "./chat-history";
import type { OrderLineSnapshot } from "./order-types";
import { parseRequestedAmountFromText } from "./stock-reply-guard";
import { extractMedicineHint, findBestInventoryMatch } from "./whatsapp-reply";

type Inv = Pick<
  InventoryItem,
  "id" | "name" | "quantity" | "prescriptionRequired"
>;

const COUNTED_UNIT_IN_REPLY =
  /\b\d+\s*(strips?|tablets?|bottles?|packs?|capsules?|goli)\b/i;

function lastUserTurnExplicitQty(priorTurns: ChatTurn[]): boolean {
  for (let i = priorTurns.length - 1; i >= 0; i--) {
    if (priorTurns[i].role === "user") {
      return parseRequestedAmountFromText(priorTurns[i].content) != null;
    }
  }
  return false;
}

function isGujaratiLatinHeuristic(t: string): boolean {
  return /\b(che|malse|joiye|ketli|bhai|shu|tame|sanje|vage|ame|nathi|ketla)\b/i.test(
    t,
  );
}

/**
 * No number+unit in this user message: never invent quantity in JSON/reply/order snapshot.
 * If their last user message already had an explicit qty, treat as same order thread.
 */
export function applyQuantityHonestyGuard(input: {
  customerText: string;
  priorTurns: ChatTurn[];
  reply: string;
  extractedMedicines?: string[];
  quantityMentioned: boolean;
  quantityAmount: number | null;
  quantityUnit: string | null;
  orderLinesSnapshot: OrderLineSnapshot[] | null;
  inventory: Inv[];
}): {
  reply: string;
  quantityMentioned: boolean;
  quantityAmount: number | null;
  quantityUnit: string | null;
  orderLinesSnapshot: OrderLineSnapshot[] | null;
} {
  if (parseRequestedAmountFromText(input.customerText)) {
    return {
      reply: input.reply,
      quantityMentioned: input.quantityMentioned,
      quantityAmount: input.quantityAmount,
      quantityUnit: input.quantityUnit,
      orderLinesSnapshot: input.orderLinesSnapshot,
    };
  }

  const continuingQty = lastUserTurnExplicitQty(input.priorTurns);
  const modelClaimsQty =
    input.quantityMentioned === true ||
    (input.quantityAmount != null && input.quantityAmount > 0);
  const replyInventsCount = COUNTED_UNIT_IN_REPLY.test(input.reply);
  const snapshotPresent = Boolean(input.orderLinesSnapshot?.length);

  if (continuingQty) {
    return {
      reply: input.reply,
      quantityMentioned: input.quantityMentioned,
      quantityAmount: input.quantityAmount,
      quantityUnit: input.quantityUnit,
      orderLinesSnapshot: input.orderLinesSnapshot,
    };
  }

  if (!modelClaimsQty && !replyInventsCount && !snapshotPresent) {
    return {
      reply: input.reply,
      quantityMentioned: input.quantityMentioned,
      quantityAmount: input.quantityAmount,
      quantityUnit: input.quantityUnit,
      orderLinesSnapshot: input.orderLinesSnapshot,
    };
  }

  const hint = extractMedicineHint(input.customerText);
  const match = findBestInventoryMatch(hint, input.inventory);
  const medName =
    match?.name ??
    (input.extractedMedicines?.[0]?.trim() || "aa dava");

  let reply = input.reply;
  if (replyInventsCount || modelClaimsQty) {
    const gu = isGujaratiLatinHeuristic(input.customerText);
    reply = gu
      ? `Ha, ${medName} available che. Ketli strip (ke ketla unit) joiye? Pachi ghar delivery ke store pickup?`
      : `Yes — ${medName} is available. How many strips or units do you need? Then: home delivery or store pickup?`;
  }

  return {
    reply,
    quantityMentioned: false,
    quantityAmount: null,
    quantityUnit: null,
    orderLinesSnapshot: null,
  };
}

/** fulfillmentPreference still null but reply both promises a mode and asks — drop the false promise. */
export function scrubPrematureFulfillmentInReply(
  reply: string,
  fulfillmentPreference: "DELIVERY" | "PICKUP" | null | undefined,
  medName: string,
): string {
  if (fulfillmentPreference != null) return reply;
  const promisesMode =
    /\b(sanje|ready rakh|taiyar rakh|pickup ma|store pickup|ghar delivery|delivery ma|aapne)\b/i.test(
      reply,
    );
  const asksMode = /\b(ghar|delivery|pickup|store)\b/i.test(reply) && /\?/.test(reply);
  if (!promisesMode || !asksMode) return reply;

  const gu = isGujaratiLatinHeuristic(reply);
  const m = medName.trim() || "aa dava";
  return gu
    ? `Ha, ${m} available che. Ghar delivery joiye ke store pickup?`
    : `Yes — ${m} is available. Home delivery or store pickup?`;
}
