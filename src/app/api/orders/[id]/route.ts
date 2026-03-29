import { NextRequest, NextResponse } from "next/server";
import { assertOwnerKey, getOwnerKeyErrorStatus } from "@/lib/auth-owner";
import { prisma } from "@/lib/prisma";

const ALLOWED = new Set(["PENDING", "COMPLETED", "CANCELLED"]);

export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    assertOwnerKey(req);
  } catch (e) {
    return NextResponse.json(
      { error: "Forbidden" },
      { status: getOwnerKeyErrorStatus(e) },
    );
  }

  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const status =
    body && typeof body === "object" && typeof (body as { status?: string }).status === "string"
      ? (body as { status: string }).status.trim().toUpperCase()
      : "";

  if (!ALLOWED.has(status)) {
    return NextResponse.json(
      { error: "Body must include status: PENDING | COMPLETED | CANCELLED" },
      { status: 400 },
    );
  }

  const order = await prisma.order.findUnique({ where: { id } });
  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  const updated = await prisma.order.update({
    where: { id },
    data: { status },
    include: { lines: true },
  });

  return NextResponse.json({ ok: true, order: updated });
}
