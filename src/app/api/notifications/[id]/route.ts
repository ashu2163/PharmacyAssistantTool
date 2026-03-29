import { NextRequest, NextResponse } from "next/server";
import { assertOwnerKey, getOwnerKeyErrorStatus } from "@/lib/auth-owner";
import { prisma } from "@/lib/prisma";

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
  const n = await prisma.storeNotification.findUnique({ where: { id } });
  if (!n) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const updated = await prisma.storeNotification.update({
    where: { id },
    data: { readAt: new Date() },
  });

  return NextResponse.json({ ok: true, notification: updated });
}
