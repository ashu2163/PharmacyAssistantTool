import { prisma } from "@/lib/prisma";

export type ChatTurn = { role: "user" | "assistant"; content: string };

function chatHistoryLimit(): number {
  const n = Number.parseInt(process.env.CHAT_HISTORY_MAX_MESSAGES ?? "16", 10);
  if (!Number.isFinite(n) || n < 1) return 16;
  return Math.min(n, 48);
}

/**
 * Recent turns for one customer. Pass customerRef from simulator / WhatsApp `from`
 * so other customers' messages do not leak into the model context.
 */
export async function loadRecentChatTurns(
  storeId: string,
  maxMessages = chatHistoryLimit(),
  customerRef?: string | null,
): Promise<ChatTurn[]> {
  const where =
    customerRef != null && customerRef !== ""
      ? { storeId, customerRef }
      : { storeId };

  const rows = await prisma.chatMessage.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: maxMessages,
    select: { direction: true, body: true },
  });
  return rows.reverse().map((m) => ({
    role: m.direction === "IN" ? ("user" as const) : ("assistant" as const),
    content: m.body,
  }));
}
