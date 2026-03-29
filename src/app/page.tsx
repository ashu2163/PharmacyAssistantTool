import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getDefaultStoreId } from "@/lib/store-default";
import { isExpired } from "@/lib/inventory-expiry";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const storeId = await getDefaultStoreId();

  const [pendingOrders, items, ordersToday] = await Promise.all([
    prisma.order.count({ where: { storeId, status: "PENDING" } }),
    prisma.inventoryItem.findMany({ where: { storeId } }),
    prisma.order.count({
      where: {
        storeId,
        createdAt: {
          gte: new Date(new Date().setHours(0, 0, 0, 0)),
        },
      },
    }),
  ]);

  const lowStock = items.filter((i) => i.quantity <= i.lowStockThreshold);
  const outOfStock = items.filter((i) => i.quantity === 0);
  const expiredWithStock = items.filter(
    (i) => i.quantity > 0 && isExpired(i.expiryDate),
  );

  const cards = [
    { label: "Orders today", value: ordersToday },
    { label: "Pending orders", value: pendingOrders },
    { label: "Low stock SKUs", value: lowStock.length },
    { label: "Out of stock", value: outOfStock.length },
    { label: "Expired (qty on hand)", value: expiredWithStock.length },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Owner dashboard
        </h1>
        <p className="mt-1 text-slate-600">
          Demo store summary. Inventory changes require the owner key (see{" "}
          <code className="rounded bg-slate-100 px-1 text-sm">README</code>).
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => (
          <div
            key={c.label}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <p className="text-sm text-slate-500">{c.label}</p>
            <p className="mt-1 text-3xl font-semibold text-slate-900">{c.value}</p>
          </div>
        ))}
      </div>

      {(lowStock.length > 0 ||
        outOfStock.length > 0 ||
        expiredWithStock.length > 0) && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
          <h2 className="font-medium text-amber-900">Alerts</h2>
          <ul className="mt-2 list-inside list-disc text-sm text-amber-900/90">
            {expiredWithStock.map((i) => (
              <li key={`exp-${i.id}`}>
                Expired stock: <strong>{i.name}</strong> ({i.quantity} units)
              </li>
            ))}
            {outOfStock.map((i) => (
              <li key={i.id}>
                Out of stock: <strong>{i.name}</strong>
              </li>
            ))}
            {lowStock
              .filter((i) => i.quantity > 0)
              .map((i) => (
                <li key={i.id}>
                  Low stock: <strong>{i.name}</strong> ({i.quantity} left, threshold{" "}
                  {i.lowStockThreshold})
                </li>
              ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <Link
          href="/inventory"
          className="inline-flex rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700"
        >
          Manage inventory
        </Link>
        <Link
          href="/whatsapp"
          className="inline-flex rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
        >
          Open WhatsApp simulator
        </Link>
      </div>
    </div>
  );
}
