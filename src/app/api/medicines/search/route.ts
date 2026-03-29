import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { normalizeMedicineName } from "@/lib/medicine-normalize";

const MAX = 25;
const MIN_LEN = 2;

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  if (q.length < MIN_LEN) {
    return NextResponse.json({ medicines: [] });
  }

  const needle = normalizeMedicineName(q);
  const medicines = await prisma.medicineMaster.findMany({
    where: {
      normalizedName: { contains: needle },
    },
    take: MAX,
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      prescriptionRequired: true,
    },
  });

  return NextResponse.json({ medicines });
}
