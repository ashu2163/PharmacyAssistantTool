import { prisma } from "./prisma";

/** Single demo store until multi-tenant auth maps users → store. */
export async function getDefaultStoreId(): Promise<string> {
  const store = await prisma.store.findFirst({ orderBy: { createdAt: "asc" } });
  if (!store) {
    throw new Error("No store found. Run: npm run db:push && npm run db:seed");
  }
  return store.id;
}
