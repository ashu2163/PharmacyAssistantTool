"use client";

import { useState } from "react";

type Row = {
  id: string;
  direction: "in" | "out";
  body: string;
  intent?: string;
  meta?: string;
};

export function WhatsAppSimulator() {
  const [text, setText] = useState("crocin che? mara bhai ne bukhar che");
  const [imageUrl, setImageUrl] = useState("");
  const [customerRef, setCustomerRef] = useState("sim:demo-customer");
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);

  async function send() {
    const t = text.trim();
    const img = imageUrl.trim();
    if ((!t && !img) || loading) return;
    setLoading(true);
    const userRow: Row = {
      id: crypto.randomUUID(),
      direction: "in",
      body: [t, img ? `(image: ${img.slice(0, 48)}…)` : ""].filter(Boolean).join("\n"),
    };
    setRows((r) => [...r, userRow]);
    setText("");
    try {
      const res = await fetch("/api/chat/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: t,
          customerRef: customerRef.trim() || "sim:default",
          ...(img ? { imageUrl: img } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? res.statusText);
      const metaParts: string[] = [];
      if (data.aiError) {
        metaParts.push(`OpenAI error: ${data.aiError}`);
      }
      if (data.usedAi === false) {
        metaParts.push(data.aiError ? "fell back to rules" : "rule-based (no API key?)");
      } else {
        metaParts.push("AI");
      }
      if (data.fulfillmentPreference) {
        metaParts.push(`fulfillment: ${data.fulfillmentPreference}`);
      }
      if (Array.isArray(data.extractedMedicines) && data.extractedMedicines.length > 0) {
        metaParts.push(`meds: ${data.extractedMedicines.join(", ")}`);
      }
      if (data.quantityMentioned === false && data.usedAi) {
        metaParts.push("qty: not specified (model should ask)");
      }
      if (data.quantityAmount != null && data.quantityAmount !== "") {
        metaParts.push(
          `qty: ${data.quantityAmount}${data.quantityUnit ? ` ${data.quantityUnit}` : ""}`,
        );
      }
      if (data.customerRef) {
        metaParts.push(`ref: ${data.customerRef}`);
      }
      if (data.orderId) {
        metaParts.push(`order: ${String(data.orderId).slice(0, 10)}…`);
      }
      if (data.orderNotificationKind) {
        metaParts.push(`sync: ${data.orderNotificationKind}`);
      }
      setRows((r) => [
        ...r,
        {
          id: crypto.randomUUID(),
          direction: "out",
          body: data.reply,
          intent: data.intent,
          meta: metaParts.join(" · "),
        },
      ]);
    } catch (e) {
      setRows((r) => [
        ...r,
        {
          id: crypto.randomUUID(),
          direction: "out",
          body: `Error: ${e instanceof Error ? e.message : "request failed"}`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 bg-teal-700 px-4 py-3 text-white">
          <span className="text-sm font-medium">Customer (simulated)</span>
        </div>
        <div className="min-h-[280px] space-y-3 overflow-y-auto p-4">
          {rows.length === 0 && (
            <p className="text-sm text-slate-500">Send a message to see replies.</p>
          )}
          {rows.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.direction === "in" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
                  m.direction === "in"
                    ? "bg-teal-600 text-white"
                    : "bg-slate-100 text-slate-900"
                }`}
              >
                <p className="whitespace-pre-wrap">{m.body}</p>
                {m.intent && (
                  <p className="mt-1 text-[10px] uppercase tracking-wide opacity-70">
                    intent: {m.intent}
                  </p>
                )}
                {m.meta && (
                  <p className="mt-1 text-[10px] text-slate-500">{m.meta}</p>
                )}
              </div>
            </div>
          ))}
        </div>
        <div className="space-y-2 border-t border-slate-100 p-3">
          <input
            value={customerRef}
            onChange={(e) => setCustomerRef(e.target.value)}
            placeholder="Customer ref (orders + chat cart) e.g. sim:demo-customer"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="Optional: prescription image URL (https://…)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <div className="flex gap-2">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && send()}
              placeholder="Gujarati/Hindi (Latin script) or English…"
              className="min-w-0 flex-1 rounded-full border border-slate-300 px-4 py-2 text-sm"
            />
            <button
              type="button"
              onClick={send}
              disabled={loading}
              className="rounded-full bg-teal-600 px-5 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50"
            >
              Send
            </button>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-sm text-slate-700">
        <h2 className="font-semibold text-slate-900">AI assistant (multilingual)</h2>
        <ul className="mt-3 list-inside list-disc space-y-2">
          <li>
            Set <code className="rounded bg-white px-1">OPENAI_API_KEY</code> in{" "}
            <code className="rounded bg-white px-1">.env</code> for GPT replies (Gujarati / Hindi
            in Latin script, English) and prescription image reading.
          </li>
          <li>Without a key, the app uses the built-in rule + fuzzy inventory matcher.</li>
          <li>
            The model asks <strong>delivery vs pickup</strong> when ordering context fits, and
            reads Rx images when you pass <strong>imageUrl</strong> (public HTTPS URL).
          </li>
          <li>
            Same <strong>customer ref</strong> keeps one open cart on the{" "}
            <a href="/orders" className="text-teal-800 underline">
              Orders
            </a>{" "}
            page; production: use WhatsApp <code className="rounded bg-white px-1">from</code> in
            the webhook body.
          </li>
        </ul>
        <p className="mt-4 text-slate-600">
          Hook <code className="rounded bg-white px-1">POST /api/webhooks/whatsapp</code> for Meta
          — map incoming media to <code className="rounded bg-white px-1">imageUrl</code> or base64
          and pass <code className="rounded bg-white px-1">from</code> as the customer id.
        </p>
      </div>
    </div>
  );
}
