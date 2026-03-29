import { NextRequest, NextResponse } from "next/server";
import { assertOwnerKey, getOwnerKeyErrorStatus } from "@/lib/auth-owner";
import { prisma } from "@/lib/prisma";
import { getDefaultStoreId } from "@/lib/store-default";
import { normalizeMedicineName } from "@/lib/medicine-normalize";

function parseExpiryDate(input: unknown): Date | null {
  if (typeof input !== "string") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d, 12, 0, 0, 0));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== mo - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return dt;
}

export async function POST(req: NextRequest) {
  try {
    assertOwnerKey(req);
  } catch (e) {
    return NextResponse.json(
      { error: "Forbidden: invalid or missing x-owner-key" },
      { status: getOwnerKeyErrorStatus(e) },
    );
  }

  const body = await req.json().catch(() => null);
  const medicineMasterId =
    typeof body?.medicineMasterId === "string" ? body.medicineMasterId : null;
  const quantityRaw = body?.quantity;
  const priceCentsRaw = body?.priceCents;
  const lowStockThresholdRaw = body?.lowStockThreshold;
  const expiryDate = parseExpiryDate(body?.expiryDate);

  if (!medicineMasterId) {
    return NextResponse.json(
      { error: "Body must include medicineMasterId from the catalog search" },
      { status: 400 },
    );
  }

  const quantity =
    typeof quantityRaw === "number" && Number.isFinite(quantityRaw) && quantityRaw >= 0
      ? Math.floor(quantityRaw)
      : 0;

  const priceCents =
    typeof priceCentsRaw === "number" &&
    Number.isFinite(priceCentsRaw) &&
    priceCentsRaw >= 0
      ? Math.floor(priceCentsRaw)
      : null;

  if (priceCents === null) {
    return NextResponse.json(
      { error: "priceCents is required (use paise, e.g. 3550 for ₹35.50)" },
      { status: 400 },
    );
  }

  if (!expiryDate) {
    return NextResponse.json(
      { error: "expiryDate is required (ISO date YYYY-MM-DD)" },
      { status: 400 },
    );
  }

  const lowStockThreshold =
    typeof lowStockThresholdRaw === "number" &&
    Number.isFinite(lowStockThresholdRaw) &&
    lowStockThresholdRaw >= 0
      ? Math.floor(lowStockThresholdRaw)
      : 10;

  const master = await prisma.medicineMaster.findUnique({
    where: { id: medicineMasterId },
  });
  if (!master) {
    return NextResponse.json({ error: "Unknown medicine in catalog" }, { status: 404 });
  }

  const storeId = await getDefaultStoreId();
  const normalizedName = normalizeMedicineName(master.name);

  const existing = await prisma.inventoryItem.findFirst({
    where: { storeId, normalizedName },
  });
  if (existing) {
    return NextResponse.json(
      { error: "This medicine is already in your inventory", duplicateOf: existing.id },
      { status: 409 },
    );
  }

  const created = await prisma.inventoryItem.create({
    data: {
      storeId,
      medicineMasterId: master.id,
      name: master.name,
      normalizedName,
      quantity,
      priceCents,
      expiryDate,
      prescriptionRequired: master.prescriptionRequired,
      lowStockThreshold,
    },
  });

  return NextResponse.json(created);
}
