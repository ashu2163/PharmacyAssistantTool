import { NextRequest, NextResponse } from "next/server";
import { resolvePharmacyReply } from "@/lib/ai-pharmacy";
import { loadRecentChatTurns } from "@/lib/chat-history";
import { syncOrderFromChat } from "@/lib/chat-order-sync";
import { prisma } from "@/lib/prisma";
import { parseChatPayload } from "@/lib/parse-chat-payload";
import { getDefaultStoreId } from "@/lib/store-default";

/**
 * Meta Cloud API verification (GET).
 * Set WHATSAPP_VERIFY_TOKEN in .env to match Meta dashboard.
 */
export async function GET(req: NextRequest) {
  const url = req.nextUrl;
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  const verify = process.env.WHATSAPP_VERIFY_TOKEN;

  if (mode === "subscribe" && verify && token === verify && challenge) {
    return new NextResponse(challenge, { status: 200 });
  }

  return NextResponse.json({ ok: true, hint: "Webhook endpoint (verify token not set or mismatch)" });
}

/**
 * Dev-friendly POST: JSON { text?, imageUrl?, imageBase64?, imageMimeType?, from? }.
 * Real Meta payloads differ — map image + text when you connect production.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const payload = parseChatPayload(body);
  if ("error" in payload) {
    return NextResponse.json({ error: payload.error }, { status: payload.status });
  }

  const storeId = await getDefaultStoreId();
  const [inventory, priorTurns] = await Promise.all([
    prisma.inventoryItem.findMany({
      where: { storeId },
      select: {
        id: true,
        name: true,
        quantity: true,
        prescriptionRequired: true,
      },
    }),
    loadRecentChatTurns(storeId, undefined, payload.customerRef),
  ]);

  const result = await resolvePharmacyReply({
    customerText: payload.text,
    imageUrl: payload.imageUrl,
    imageBase64: payload.imageBase64,
    imageMimeType: payload.imageMimeType,
    priorTurns,
    inventory,
  });

  const orderSync = await syncOrderFromChat({
    storeId,
    customerRef: payload.customerRef,
    inventory,
    orderLinesSnapshot: result.orderLinesSnapshot ?? null,
    extractedMedicines: result.extractedMedicines,
    quantityAmount: result.quantityAmount ?? null,
    quantityMentioned: result.quantityMentioned === true,
    fulfillmentPreference: result.fulfillmentPreference ?? null,
  });

  await prisma.$transaction([
    prisma.chatMessage.create({
      data: {
        storeId,
        customerRef: payload.customerRef,
        direction: "IN",
        body: [
          payload.text.trim(),
          payload.imageUrl ? "[image URL]" : "",
          payload.imageBase64 ? "[image base64]" : "",
        ]
          .filter(Boolean)
          .join(" "),
        intent: result.intent,
      },
    }),
    prisma.chatMessage.create({
      data: {
        storeId,
        customerRef: payload.customerRef,
        direction: "OUT",
        body: result.reply,
        intent: result.intent,
      },
    }),
  ]);

  return NextResponse.json({
    intent: result.intent,
    reply: result.reply,
    usedAi: result.usedAi,
    extractedMedicines: result.extractedMedicines,
    fulfillmentPreference: result.fulfillmentPreference ?? null,
    quantityMentioned: result.quantityMentioned ?? null,
    quantityAmount: result.quantityAmount ?? null,
    quantityUnit: result.quantityUnit ?? null,
    orderLinesSnapshot: result.orderLinesSnapshot ?? null,
    orderId: orderSync.orderId,
    orderNotificationKind: orderSync.notificationKind,
    customerRef: payload.customerRef,
    ...(result.aiError ? { aiError: result.aiError } : {}),
    note: "Outbound WhatsApp send not configured — response is what you would send via API.",
  });
}
