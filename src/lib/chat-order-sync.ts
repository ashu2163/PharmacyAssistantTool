import type { InventoryItem } from "@prisma/client";
import type { OrderLineSnapshot } from "@/lib/order-types";
import { prisma } from "@/lib/prisma";
import { findBestInventoryMatch } from "@/lib/whatsapp-reply";

type Inv = Pick<
  InventoryItem,
  "id" | "name" | "quantity" | "prescriptionRequired"
>;

const ADDON_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

function normalizeMedicineName(raw: string, inventory: Inv[]): string {
  const t = raw.trim();
  if (!t) return "";
  const m = findBestInventoryMatch(t, inventory);
  return m?.name ?? t;
}

function normalizeLines(
  rows: OrderLineSnapshot[],
  inventory: Inv[],
): { medicine: string; quantity: number }[] {
  const out: { medicine: string; quantity: number }[] = [];
  for (const r of rows) {
    const med = normalizeMedicineName(r.medicine, inventory);
    const q = Number.isFinite(r.quantity) ? Math.max(1, Math.floor(r.quantity)) : 1;
    if (med) out.push({ medicine: med, quantity: q });
  }
  return out;
}

function linesSignature(lines: { medicine: string; quantity: number }[]): string {
  return [...lines]
    .map((l) => `${l.medicine}\t${l.quantity}`)
    .sort()
    .join("|");
}

function buildFallbackLines(
  extractedMedicines: string[] | undefined,
  quantityAmount: number | null,
  quantityMentioned: boolean,
): OrderLineSnapshot[] | null {
  if (!extractedMedicines?.length) return null;
  if (!quantityMentioned && (quantityAmount == null || quantityAmount <= 0)) return null;
  const qty =
    quantityAmount != null && quantityAmount > 0 ? Math.floor(quantityAmount) : 1;
  if (extractedMedicines.length === 1) {
    return [{ medicine: extractedMedicines[0], quantity: qty }];
  }
  return null;
}

/** Merge one new line into an existing cart (same visit) when the model omits full snapshot. */
function mergeOneLineInto(
  existing: { medicine: string; quantity: number }[],
  add: { medicine: string; quantity: number },
): { medicine: string; quantity: number }[] {
  const map = new Map<string, { medicine: string; quantity: number }>();
  for (const l of existing) {
    map.set(l.medicine.toLowerCase(), { ...l });
  }
  map.set(add.medicine.toLowerCase(), add);
  return Array.from(map.values());
}

export type SyncOrderResult = {
  orderId: string | null;
  notificationKind: string | null;
};

/**
 * Upserts the customer's open cart (PENDING) or opens a follow-on order after COMPLETED.
 * Creates store notifications when the cart changes meaningfully.
 */
export async function syncOrderFromChat(input: {
  storeId: string;
  customerRef: string;
  inventory: Inv[];
  orderLinesSnapshot: OrderLineSnapshot[] | null | undefined;
  extractedMedicines?: string[];
  quantityAmount: number | null;
  quantityMentioned: boolean;
  fulfillmentPreference: "DELIVERY" | "PICKUP" | null;
}): Promise<SyncOrderResult> {
  const snapNorm = input.orderLinesSnapshot?.length
    ? normalizeLines(input.orderLinesSnapshot, input.inventory)
    : [];
  const fallbackRows =
    snapNorm.length > 0
      ? null
      : buildFallbackLines(
          input.extractedMedicines,
          input.quantityAmount,
          input.quantityMentioned,
        );
  const fbNorm = fallbackRows?.length
    ? normalizeLines(fallbackRows, input.inventory)
    : [];

  const openOrder = await prisma.order.findFirst({
    where: { storeId: input.storeId, customerRef: input.customerRef, status: "PENDING" },
    orderBy: { updatedAt: "desc" },
    include: { lines: true },
  });

  let rawLines: { medicine: string; quantity: number }[] = [];

  if (openOrder) {
    if (snapNorm.length > 0) {
      rawLines = snapNorm;
    } else if (fbNorm.length === 1) {
      rawLines = mergeOneLineInto(
        openOrder.lines.map((l) => ({ medicine: l.medicine, quantity: l.quantity })),
        fbNorm[0],
      );
    } else {
      return { orderId: openOrder.id, notificationKind: null };
    }
  } else {
    rawLines = snapNorm.length > 0 ? snapNorm : fbNorm;
    if (!rawLines.length) {
      return { orderId: null, notificationKind: null };
    }
  }

  const fulfillment = input.fulfillmentPreference ?? undefined;
  const newSig = linesSignature(rawLines);

  if (openOrder) {
    const oldSig = linesSignature(openOrder.lines);
    const fulfillmentChanged =
      fulfillment != null && fulfillment !== openOrder.fulfillmentPreference;
    const linesChanged = oldSig !== newSig;

    if (!linesChanged && !fulfillmentChanged) {
      return { orderId: openOrder.id, notificationKind: null };
    }

    await prisma.$transaction([
      prisma.orderLine.deleteMany({ where: { orderId: openOrder.id } }),
      prisma.orderLine.createMany({
        data: rawLines.map((l) => ({
          orderId: openOrder.id,
          medicine: l.medicine,
          quantity: l.quantity,
        })),
      }),
      prisma.order.update({
        where: { id: openOrder.id },
        data: {
          ...(fulfillment != null ? { fulfillmentPreference: fulfillment } : {}),
          updatedAt: new Date(),
        },
      }),
    ]);

    await prisma.storeNotification.create({
      data: {
        storeId: input.storeId,
        orderId: openOrder.id,
        kind: "ORDER_UPDATED",
        title: "Order updated (chat)",
        body: `${input.customerRef}: ${rawLines.map((l) => `${l.medicine} ×${l.quantity}`).join(", ")}`,
      },
    });

    return { orderId: openOrder.id, notificationKind: "ORDER_UPDATED" };
  }

  const since = new Date(Date.now() - ADDON_WINDOW_MS);
  const recentCompleted = await prisma.order.findFirst({
    where: {
      storeId: input.storeId,
      customerRef: input.customerRef,
      status: "COMPLETED",
      updatedAt: { gte: since },
    },
    orderBy: { updatedAt: "desc" },
  });

  if (recentCompleted) {
    const order = await prisma.order.create({
      data: {
        storeId: input.storeId,
        customerRef: input.customerRef,
        status: "PENDING",
        fulfillmentPreference: fulfillment ?? recentCompleted.fulfillmentPreference,
        followsCompletedOrderId: recentCompleted.id,
        note: `Add-on after completed order ${recentCompleted.id.slice(0, 8)}…`,
        lines: {
          create: rawLines.map((l) => ({
            medicine: l.medicine,
            quantity: l.quantity,
          })),
        },
      },
    });

    await prisma.storeNotification.create({
      data: {
        storeId: input.storeId,
        orderId: order.id,
        kind: "ADDON_AFTER_COMPLETED",
        title: "New items after completed order",
        body: `${input.customerRef} added more after order ${recentCompleted.id.slice(0, 8)}… — ${rawLines.map((l) => `${l.medicine} ×${l.quantity}`).join(", ")}`,
      },
    });

    return { orderId: order.id, notificationKind: "ADDON_AFTER_COMPLETED" };
  }

  const order = await prisma.order.create({
    data: {
      storeId: input.storeId,
      customerRef: input.customerRef,
      status: "PENDING",
      fulfillmentPreference: fulfillment,
      lines: {
        create: rawLines.map((l) => ({
          medicine: l.medicine,
          quantity: l.quantity,
        })),
      },
    },
  });

  await prisma.storeNotification.create({
    data: {
      storeId: input.storeId,
      orderId: order.id,
      kind: "ORDER_CREATED",
      title: "New order (chat)",
      body: `${input.customerRef}: ${rawLines.map((l) => `${l.medicine} ×${l.quantity}`).join(", ")}`,
    },
  });

  return { orderId: order.id, notificationKind: "ORDER_CREATED" };
}
