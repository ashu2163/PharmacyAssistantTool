import { NextRequest, NextResponse } from "next/server";
import { assertOwnerKey, getOwnerKeyErrorStatus } from "@/lib/auth-owner";
import { prisma } from "@/lib/prisma";
import { getDefaultStoreId } from "@/lib/store-default";

export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    assertOwnerKey(req);
  } catch (e) {
    return NextResponse.json(
      { error: "Forbidden: invalid or missing x-owner-key" },
      { status: getOwnerKeyErrorStatus(e) },
    );
  }

  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const delta = typeof body?.delta === "number" ? body.delta : null;
  if (delta === null || !Number.isFinite(delta)) {
    return NextResponse.json({ error: "Body must include numeric delta" }, { status: 400 });
  }

  const storeId = await getDefaultStoreId();
  const item = await prisma.inventoryItem.findFirst({
    where: { id, storeId },
  });
  if (!item) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const nextQty = Math.max(0, item.quantity + delta);
  const updated = await prisma.inventoryItem.update({
    where: { id },
    data: { quantity: nextQty },
  });

  return NextResponse.json(updated);
}
