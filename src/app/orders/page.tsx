import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getDefaultStoreId } from "@/lib/store-default";
import { OrdersStaffClient, type NotifRow, type OrderRow } from "./orders-staff-client";

export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const storeId = await getDefaultStoreId();
  const [orders, notifications] = await Promise.all([
    prisma.order.findMany({
      where: { storeId },
      include: { lines: true },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.storeNotification.findMany({
      where: { storeId },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
  ]);

  const orderRows: OrderRow[] = orders.map((o) => ({
    id: o.id,
    customerRef: o.customerRef,
    status: o.status,
    note: o.note,
    fulfillmentPreference: o.fulfillmentPreference,
    followsCompletedOrderId: o.followsCompletedOrderId,
    lines: o.lines.map((l) => ({
      id: l.id,
      medicine: l.medicine,
      quantity: l.quantity,
    })),
  }));

  const notifRows: NotifRow[] = notifications.map((n) => ({
    id: n.id,
    kind: n.kind,
    title: n.title,
    body: n.body,
    readAt: n.readAt?.toISOString() ?? null,
    createdAt: n.createdAt.toISOString(),
    orderId: n.orderId,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Orders</h1>
        <p className="mt-1 text-slate-600">
          Chat builds <strong>PENDING</strong> carts from AI <code className="text-sm">orderLinesSnapshot</code>.
          Updates notify staff; add-ons after <strong>COMPLETED</strong> open a linked follow-on order (7-day
          window).
        </p>
      </div>

      <OrdersStaffClient orders={orderRows} notifications={notifRows} />

      {orders.length === 0 && (
        <p className="text-slate-500">
          No orders yet. Use the{" "}
          <Link href="/whatsapp" className="text-teal-700 underline">
            WhatsApp simulator
          </Link>{" "}
          — set a customer ref and chat with the AI.
        </p>
      )}
    </div>
  );
}
