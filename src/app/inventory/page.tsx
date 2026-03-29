import { prisma } from "@/lib/prisma";
import { getDefaultStoreId } from "@/lib/store-default";
import { InventoryClient } from "./inventory-client";

export const dynamic = "force-dynamic";

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const storeId = await getDefaultStoreId();
  const query = (q ?? "").trim();

  const items = await prisma.inventoryItem.findMany({
    where: {
      storeId,
      ...(query
        ? {
            OR: [
              { name: { contains: query } },
              { normalizedName: { contains: query.toLowerCase() } },
            ],
          }
        : {}),
    },
    orderBy: { name: "asc" },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Inventory</h1>
        <p className="mt-1 text-slate-600">
          Search is partial match on name. Stock adjustments send header{" "}
          <code className="rounded bg-slate-100 px-1 text-sm">x-owner-key</code>{" "}
          from the browser (demo only).
        </p>
      </div>
      <InventoryClient initialQuery={query} items={items} />
    </div>
  );
}
