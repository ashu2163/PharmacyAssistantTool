"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";
import type { InventoryItem } from "@prisma/client";
import { isExpired, isExpiringSoon } from "@/lib/inventory-expiry";

type Props = {
  initialQuery: string;
  items: InventoryItem[];
};

type MedicineOption = {
  id: string;
  name: string;
  prescriptionRequired: boolean;
};

function formatPrice(cents: number): string {
  return `₹${(cents / 100).toFixed(2)}`;
}

function formatExpiry(iso: Date | string): string {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function parseRupeesToCents(input: string): number | null {
  const t = input.trim();
  if (!t) return null;
  const n = Number.parseFloat(t.replace(/,/g, ""));
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

export function InventoryClient({ initialQuery, items }: Props) {
  const router = useRouter();
  const [q, setQ] = useState(initialQuery);
  const [ownerKey, setOwnerKey] = useState("");
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  const [addQuery, setAddQuery] = useState("");
  const [debouncedAddQuery, setDebouncedAddQuery] = useState("");
  const [medicineOptions, setMedicineOptions] = useState<MedicineOption[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [addLoading, setAddLoading] = useState(false);
  const [selectedMedicine, setSelectedMedicine] = useState<MedicineOption | null>(null);
  const [addQty, setAddQty] = useState("0");
  const [addPriceInr, setAddPriceInr] = useState("");
  const [addExpiry, setAddExpiry] = useState("");
  const [addLowStock, setAddLowStock] = useState("10");

  useEffect(() => {
    setOwnerKey(window.localStorage.getItem("ownerKey") ?? "");
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedAddQuery(addQuery.trim()), 300);
    return () => clearTimeout(t);
  }, [addQuery]);

  useEffect(() => {
    if (debouncedAddQuery.length < 2) {
      setMedicineOptions([]);
      setAddLoading(false);
      return;
    }
    let cancelled = false;
    setAddLoading(true);
    fetch(`/api/medicines/search?q=${encodeURIComponent(debouncedAddQuery)}`)
      .then((res) => res.json())
      .then((data: { medicines?: MedicineOption[] }) => {
        if (!cancelled) setMedicineOptions(data.medicines ?? []);
      })
      .catch(() => {
        if (!cancelled) setMedicineOptions([]);
      })
      .finally(() => {
        if (!cancelled) setAddLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [debouncedAddQuery]);

  const selectMedicine = useCallback((m: MedicineOption) => {
    setSelectedMedicine(m);
    setAddQuery(m.name);
    setAddOpen(false);
  }, []);

  const resetAddForm = useCallback(() => {
    setAddQuery("");
    setDebouncedAddQuery("");
    setMedicineOptions([]);
    setSelectedMedicine(null);
    setAddQty("0");
    setAddPriceInr("");
    setAddExpiry("");
    setAddLowStock("10");
  }, []);

  async function addToInventory(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    if (!selectedMedicine) {
      setMessage("Pick a medicine from the catalog list (type at least 2 characters).");
      return;
    }
    const qty = Number.parseInt(addQty, 10);
    if (!Number.isFinite(qty) || qty < 0) {
      setMessage("Enter a valid starting stock (0 or more).");
      return;
    }
    const low = Number.parseInt(addLowStock, 10);
    if (!Number.isFinite(low) || low < 0) {
      setMessage("Enter a valid low-stock alert threshold.");
      return;
    }
    const priceCents = parseRupeesToCents(addPriceInr);
    if (priceCents === null) {
      setMessage("Enter a valid price in ₹ (required).");
      return;
    }
    const expiryTrim = addExpiry.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiryTrim)) {
      setMessage("Select an expiry date (required).");
      return;
    }

    const res = await fetch("/api/inventory", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-owner-key": ownerKey,
      },
      body: JSON.stringify({
        medicineMasterId: selectedMedicine.id,
        quantity: qty,
        priceCents,
        expiryDate: expiryTrim,
        lowStockThreshold: low,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMessage(data.error ?? `Error ${res.status}`);
      return;
    }
    setMessage("Medicine added to inventory.");
    resetAddForm();
    startTransition(() => router.refresh());
  }

  function persistOwnerKey(next: string) {
    setOwnerKey(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("ownerKey", next);
    }
  }

  function search(e: React.FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    startTransition(() => router.push(`/inventory?${params.toString()}`));
  }

  async function adjust(id: string, delta: number) {
    setMessage(null);
    const res = await fetch(`/api/inventory/${id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-owner-key": ownerKey,
      },
      body: JSON.stringify({ delta }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMessage(data.error ?? `Error ${res.status}`);
      return;
    }
    setMessage("Updated.");
    startTransition(() => router.refresh());
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <label className="block text-sm font-medium text-slate-700">
          Owner API key (demo)
        </label>
        <input
          type="password"
          value={ownerKey}
          onChange={(e) => persistOwnerKey(e.target.value)}
          placeholder="Same as OWNER_API_KEY in .env"
          className="mt-1 w-full max-w-md rounded-md border border-slate-300 px-3 py-2 text-sm"
        />
        <p className="mt-1 text-xs text-slate-500">
          Matches server env <code>OWNER_API_KEY</code>. Staff UI would omit this field.
        </p>
      </div>

      <form onSubmit={search} className="flex flex-wrap gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search medicine name…"
          className="min-w-[200px] flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          Search
        </button>
      </form>

      <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-4">
        <h2 className="text-sm font-semibold text-slate-900">Add medicine (catalog)</h2>
        <p className="mt-1 text-xs text-slate-600">
          Type at least 2 characters to search the Indian medicine master list, then pick a row
          to avoid typos. Requires owner key above.
        </p>
        <form onSubmit={addToInventory} className="mt-3 space-y-3">
          <div className="relative">
            <label className="block text-xs font-medium text-slate-700">Medicine</label>
            <input
              type="text"
              value={addQuery}
              onChange={(e) => {
                setAddQuery(e.target.value);
                setSelectedMedicine(null);
                setAddOpen(true);
              }}
              onFocus={() => setAddOpen(true)}
              placeholder="e.g. paracetamol, crocin, azith…"
              autoComplete="off"
              className="mt-1 w-full max-w-xl rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
            {selectedMedicine && (
              <p className="mt-1 text-xs text-teal-800">
                Selected: {selectedMedicine.name}
                {selectedMedicine.prescriptionRequired ? " · Rx" : ""}
              </p>
            )}
            {addOpen && addQuery.trim().length >= 2 && (
              <ul
                className="absolute z-20 mt-1 max-h-56 w-full max-w-xl overflow-auto rounded-md border border-slate-200 bg-white py-1 text-sm shadow-lg"
                role="listbox"
              >
                {addLoading && (
                  <li className="px-3 py-2 text-slate-500">Searching…</li>
                )}
                {!addLoading && medicineOptions.length === 0 && (
                  <li className="px-3 py-2 text-slate-500">No matches</li>
                )}
                {!addLoading &&
                  medicineOptions.map((m) => (
                    <li key={m.id}>
                      <button
                        type="button"
                        className="w-full px-3 py-2 text-left hover:bg-slate-100"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => selectMedicine(m)}
                      >
                        {m.name}
                        {m.prescriptionRequired ? (
                          <span className="ml-2 text-xs text-amber-700">Rx</span>
                        ) : null}
                      </button>
                    </li>
                  ))}
              </ul>
            )}
          </div>
          <div className="flex flex-wrap gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Starting stock</label>
              <input
                type="number"
                min={0}
                value={addQty}
                onChange={(e) => setAddQty(e.target.value)}
                className="mt-1 w-28 rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Price (₹, required)
              </label>
              <input
                type="text"
                inputMode="decimal"
                placeholder="e.g. 35.50"
                value={addPriceInr}
                onChange={(e) => setAddPriceInr(e.target.value)}
                required
                className="mt-1 w-32 rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Expiry date (required)
              </label>
              <input
                type="date"
                value={addExpiry}
                onChange={(e) => setAddExpiry(e.target.value)}
                required
                className="mt-1 w-44 rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Low-stock alert at</label>
              <input
                type="number"
                min={0}
                value={addLowStock}
                onChange={(e) => setAddLowStock(e.target.value)}
                className="mt-1 w-28 rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={pending}
            className="rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50"
          >
            Add to inventory
          </button>
        </form>
      </div>

      {message && (
        <p className="text-sm text-teal-700" role="status">
          {message}
        </p>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-medium">Medicine</th>
              <th className="px-4 py-3 font-medium">Stock</th>
              <th className="px-4 py-3 font-medium">Price</th>
              <th className="px-4 py-3 font-medium">Expiry</th>
              <th className="px-4 py-3 font-medium">Rx required</th>
              <th className="px-4 py-3 font-medium">Adjust</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  No rows. Run seed or widen search.
                </td>
              </tr>
            ) : (
              items.map((row) => (
                <tr key={row.id} className="border-b border-slate-100">
                  <td className="px-4 py-3 font-medium text-slate-900">{row.name}</td>
                  <td className="px-4 py-3">
                    <span
                      className={
                        row.quantity === 0
                          ? "text-red-600"
                          : row.quantity <= row.lowStockThreshold
                            ? "text-amber-700"
                            : "text-slate-800"
                      }
                    >
                      {row.quantity === 0 ? "Out" : row.quantity}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {formatPrice(row.priceCents)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-0.5">
                      <span
                        className={
                          isExpired(row.expiryDate)
                            ? "font-medium text-red-700"
                            : isExpiringSoon(row.expiryDate)
                              ? "text-amber-800"
                              : "text-slate-700"
                        }
                      >
                        {formatExpiry(row.expiryDate)}
                      </span>
                      {row.quantity > 0 && isExpired(row.expiryDate) && (
                        <span className="text-xs font-medium text-red-600">Expired</span>
                      )}
                      {row.quantity > 0 &&
                        !isExpired(row.expiryDate) &&
                        isExpiringSoon(row.expiryDate) && (
                          <span className="text-xs text-amber-700">Expires soon</span>
                        )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {row.prescriptionRequired ? (
                      <span className="text-amber-800">Yes</span>
                    ) : (
                      <span className="text-slate-500">No</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => adjust(row.id, -1)}
                        className="rounded border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50"
                      >
                        −1
                      </button>
                      <button
                        type="button"
                        onClick={() => adjust(row.id, 1)}
                        className="rounded border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50"
                      >
                        +1
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
