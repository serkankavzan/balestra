/**
 * Deneme verisi. Gerçek üye verisi içermez.
 * Çalıştırma: npm run db:seed
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { dueDateFor, periodLabel, periodOf } from "../src/lib/billing";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

async function main() {
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "Balestra2026!";
  const parentPassword = process.env.SEED_PARENT_PASSWORD ?? "Veli2026!";

  const club = await db.club.upsert({
    where: { slug: "balestra" },
    update: {},
    create: { name: "Balestra Spor", slug: "balestra" },
  });

  const demo = process.env.SEED_DEMO !== "false";
  const branchData = !demo ? [] : [
    { name: "Ankara", city: "Ankara" },
    { name: "İstanbul", city: "İstanbul" },
    { name: "İzmir", city: "İzmir" },
  ];
  const branches = await Promise.all(
    branchData.map((b) =>
      db.branch.upsert({ where: { clubId_name: { clubId: club.id, name: b.name } }, update: {}, create: { ...b, clubId: club.id } }),
    ),
  );
  const [ank, ist] = branches;
  if (!demo) {
    await createAdmin(club.id, adminPassword);
    console.log(`Kulüp ve yönetici hazır (deneme verisi yok). Yönetici: yonetici@balestra.test / ${adminPassword}`);
    return;
  }

  const groupData = [
    { name: "ANK GRUP-3", branchId: ank.id, monthlyFee: "8000.00" },
    { name: "ANK GRUP-4", branchId: ank.id, monthlyFee: "7500.00" },
    { name: "İST GRUP-1", branchId: ist.id, monthlyFee: "9000.00" },
  ];
  const groups = await Promise.all(
    groupData.map((g) =>
      db.trainingGroup.upsert({ where: { clubId_name: { clubId: club.id, name: g.name } }, update: {}, create: { ...g, clubId: club.id } }),
    ),
  );

  await createAdmin(club.id, adminPassword);

  const parent = await db.user.upsert({
    where: { email: "veli@balestra.test" },
    update: {},
    create: {
      clubId: club.id,
      email: "veli@balestra.test",
      name: "Deneme Veli",
      phone: "+905550000000",
      role: "PARENT",
      passwordHash: await bcrypt.hash(parentPassword, 12),
    },
  });

  if ((await db.member.count({ where: { clubId: club.id } })) === 0) {
    const kids = [
      { firstName: "DENEME", lastName: "SPORCU", groupId: groups[0].id, branchId: ank.id },
      { firstName: "ÖRNEK", lastName: "SPORCU", groupId: groups[1].id, branchId: ank.id },
      { firstName: "TEST", lastName: "ÜYE", groupId: groups[2].id, branchId: ist.id },
    ];
    const start = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 2, 1));
    for (const [idx, k] of kids.entries()) {
      const m = await db.member.create({ data: { ...k, clubId: club.id, startDate: start } });
      if (idx < 2) await db.guardian.create({ data: { userId: parent.id, memberId: m.id, relation: "Anne" } });
      const group = groups.find((g) => g.id === k.groupId)!;
      for (let back = 1; back >= 0; back--) {
        const d = new Date();
        const period = periodOf(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - back, 1)));
        await db.invoice.create({
          data: {
            clubId: club.id,
            memberId: m.id,
            type: "AİDAT",
            period,
            description: `${periodLabel(period)} aidatı · ${group.name}`,
            amount: group.monthlyFee,
            dueDate: dueDateFor(period),
          },
        });
      }
    }
  }

  console.log("Deneme verisi hazır.");
  console.log(`Yönetici: yonetici@balestra.test / ${adminPassword}`);
  console.log(`Veli:     veli@balestra.test / ${parentPassword}`);
}

async function createAdmin(clubId: string, password: string) {
  await db.user.upsert({
    where: { email: "yonetici@balestra.test" },
    update: {},
    create: {
      clubId,
      email: "yonetici@balestra.test",
      name: "Kulüp Yöneticisi",
      role: "ADMIN",
      passwordHash: await bcrypt.hash(password, 12),
    },
  });
}

main().finally(() => db.$disconnect());
