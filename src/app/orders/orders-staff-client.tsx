"use client";

import { useEffect, useState } from "react";

export type OrderRow = {
  id: string;
  customerRef: string;
  status: string;
  note: string | null;
  fulfillmentPreference: string | null;
  followsCompletedOrderId: string | null;
  lines: { id: string; medicine: string; quantity: number }[];
};

export type NotifRow = {
  id: string;
  kind: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
  orderId: string | null;
};

export function OrdersStaffClient({
  orders,
  notifications,
}: {
  orders: OrderRow[];
  notifications: NotifRow[];
}) {
  const [ownerKey, setOwnerKey] = useState("");

  useEffect(() => {
    setOwnerKey(window.localStorage.getItem("ownerKey") ?? "");
  }, []);

  function persistKey(next: string) {
    setOwnerKey(next);
    window.localStorage.setItem("ownerKey", next);
  }

  async function completeOrder(id: string) {
    const res = await fetch(`/api/orders/${id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-owner-key": ownerKey,
      },
      body: JSON.stringify({ status: "COMPLETED" }),
    });
    if (!res.ok) {
      const t = await res.text();
      alert(t || res.statusText);
      return;
    }
    window.location.reload();
  }

  async function dismissNotif(id: string) {
    const res = await fetch(`/api/notifications/${id}`, {
      method: "PATCH",
      headers: { "x-owner-key": ownerKey },
    });
    if (!res.ok) {
      alert(await res.text());
      return;
    }
    window.location.reload();
  }

  const unread = notifications.filter((n) => !n.readAt);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-sm font-medium text-slate-800">Staff key (same as inventory)</p>
        <input
          type="password"
          value={ownerKey}
          onChange={(e) => persistKey(e.target.value)}
          placeholder="OWNER_API_KEY from .env"
          className="mt-2 w-full max-w-md rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </div>

      {unread.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4">
          <h2 className="text-sm font-semibold text-amber-950">
            Store alerts ({unread.length} unread)
          </h2>
          <ul className="mt-3 space-y-2">
            {unread.map((n) => (
              <li
                key={n.id}
                className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-amber-200 bg-white p-3 text-sm"
              >
                <div>
                  <p className="font-medium text-slate-900">{n.title}</p>
                  <p className="mt-1 text-slate-600">{n.body}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    {n.kind} · {new Date(n.createdAt).toLocaleString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => dismissNotif(n.id)}
                  className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-medium hover:bg-slate-50"
                >
                  Mark read
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ul className="space-y-4">
        {orders.map((o) => (
          <li
            key={o.id}
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs text-slate-500">{o.id.slice(0, 12)}…</span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                  o.status === "PENDING"
                    ? "bg-amber-100 text-amber-900"
                    : o.status === "COMPLETED"
                      ? "bg-teal-100 text-teal-900"
                      : "bg-slate-100 text-slate-800"
                }`}
              >
                {o.status}
              </span>
            </div>
            <p className="mt-2 text-sm text-slate-600">Customer: {o.customerRef}</p>
            {o.fulfillmentPreference && (
              <p className="text-sm text-slate-600">
                Fulfillment: {o.fulfillmentPreference}
              </p>
            )}
            {o.followsCompletedOrderId && (
              <p className="mt-1 text-xs font-medium text-rose-700">
                Add-on after completed order — check prior bag / handover
              </p>
            )}
            <ul className="mt-2 list-inside list-disc text-sm text-slate-800">
              {o.lines.map((l) => (
                <li key={l.id}>
                  {l.medicine} × {l.quantity}
                </li>
              ))}
            </ul>
            {o.note && (
              <p className="mt-2 text-sm italic text-slate-500">{o.note}</p>
            )}
            {o.status === "PENDING" && (
              <button
                type="button"
                onClick={() => completeOrder(o.id)}
                className="mt-3 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
              >
                Mark completed (handed to customer)
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
