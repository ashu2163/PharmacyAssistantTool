import { PrismaClient } from "@prisma/client";
import { normalizeMedicineName } from "../src/lib/medicine-normalize";
import { buildMedicineMasterSeedRows } from "./medicine-master-source";

const prisma = new PrismaClient();

async function main() {
  await prisma.orderLine.deleteMany();
  await prisma.order.deleteMany();
  await prisma.chatMessage.deleteMany();
  await prisma.inventoryItem.deleteMany();
  await prisma.store.deleteMany();
  await prisma.medicineMaster.deleteMany();

  const masterRows = buildMedicineMasterSeedRows();
  await prisma.medicineMaster.createMany({
    data: masterRows.map((r) => ({
      name: r.name,
      normalizedName: normalizeMedicineName(r.name),
      prescriptionRequired: r.prescriptionRequired,
    })),
  });

  const store = await prisma.store.create({
    data: { name: "Demo Pharmacy" },
  });

  const demoItems: {
    masterName: string;
    quantity: number;
    priceCents: number;
    expiryDate: Date;
    prescriptionRequired?: boolean;
    lowStockThreshold?: number;
  }[] = [
    {
      masterName: "Crocin 500mg Tablet",
      quantity: 120,
      priceCents: 3500,
      expiryDate: new Date(Date.UTC(2027, 5, 30)),
    },
    {
      masterName: "Paracetamol 650mg Tablet",
      quantity: 12,
      priceCents: 2800,
      expiryDate: new Date(Date.UTC(2024, 0, 15)),
    },
    {
      masterName: "Azithromycin 500mg Tablet",
      quantity: 45,
      priceCents: 18900,
      prescriptionRequired: true,
      expiryDate: new Date(Date.UTC(2026, 11, 1)),
    },
    {
      masterName: "ORS Powder (WHO formula)",
      quantity: 200,
      priceCents: 2200,
      expiryDate: new Date(Date.UTC(2028, 2, 20)),
    },
    {
      masterName: "Lantus Solostar",
      quantity: 8,
      priceCents: 45000,
      prescriptionRequired: true,
      lowStockThreshold: 5,
      expiryDate: new Date(Date.UTC(2026, 3, 10)),
    },
  ];

  for (const item of demoItems) {
    const key = normalizeMedicineName(item.masterName);
    const master = await prisma.medicineMaster.findUnique({
      where: { normalizedName: key },
    });
    if (!master) {
      throw new Error(`Seed missing medicine master: ${item.masterName}`);
    }
    await prisma.inventoryItem.create({
      data: {
        storeId: store.id,
        medicineMasterId: master.id,
        name: master.name,
        normalizedName: master.normalizedName,
        quantity: item.quantity,
        priceCents: item.priceCents,
        expiryDate: item.expiryDate,
        prescriptionRequired: item.prescriptionRequired ?? master.prescriptionRequired,
        lowStockThreshold: item.lowStockThreshold ?? 10,
      },
    });
  }

  await prisma.order.create({
    data: {
      storeId: store.id,
      customerRef: "wa:+919999000001",
      status: "PENDING",
      note: "Demo draft from simulator",
      lines: {
        create: [{ medicine: "Crocin 500mg Tablet", quantity: 1 }],
      },
    },
  });

  console.log("Seeded store:", store.id, "| medicine master rows:", masterRows.length);
}

main()
  .then(() => prisma.$disconnect())
  .catch((e) => {
    console.error(e);
    prisma.$disconnect();
    process.exit(1);
  });
