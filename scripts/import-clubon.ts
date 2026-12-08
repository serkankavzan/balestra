/**
 * ClubON dışa aktarım dosyasını Balestra veritabanına aktarır.
 * Kullanım: npx tsx scripts/import-clubon.ts <dosya.json> [kulüp-slug]
 * Tekrar çalıştırılabilir: kayıtlar ClubON kimliğine (externalId) göre güncellenir.
 * Veli hesapları şifresiz açılır; şifre panelden "Giriş şifresi oluştur" ile verilir.
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import {
  branchCity, inferGroupFees, latestMemberFees, mapMember, mapPayment, planParents, type ClubOnExport,
} from "../src/lib/import/clubon";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

async function main() {
  const [file, slug = "balestra"] = process.argv.slice(2);
  if (!file) throw new Error("Dosya yolu verin: npx tsx scripts/import-clubon.ts export.json");
  const data = JSON.parse(readFileSync(file, "utf8")) as ClubOnExport;
  const club = await db.club.findUniqueOrThrow({ where: { slug } });

  const rawMembers = data.members.data;
  const members = rawMembers.map(mapMember);
  const seen = new Set<string>();
  const rawPayments = data.payments.filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
  const groupNames = new Set(members.map((m) => m.group).filter((g): g is string => Boolean(g)).map((g) => g.toLocaleUpperCase("tr-TR")));
  const invoices = rawPayments.map((p) => mapPayment(p, groupNames));
  const fees = inferGroupFees(members, invoices);
  const memberFees = latestMemberFees(invoices);

  // Şubeler
  const branchIds = new Map<string, string>();
  for (const name of new Set(members.map((m) => m.branch))) {
    const b = await db.branch.upsert({
      where: { clubId_name: { clubId: club.id, name } },
      update: {},
      create: { clubId: club.id, name, city: branchCity(name) },
    });
    branchIds.set(name, b.id);
  }

  // Gruplar: şubesi, üyelerinin en çok bulunduğu şube
  const groupIds = new Map<string, string>();
  for (const g of new Set(members.map((m) => m.group).filter((x): x is string => Boolean(x)))) {
    const counts = new Map<string, number>();
    for (const m of members.filter((x) => x.group === g)) counts.set(m.branch, (counts.get(m.branch) ?? 0) + 1);
    const branch = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const grp = await db.trainingGroup.upsert({
      where: { clubId_name: { clubId: club.id, name: g } },
      update: { monthlyFee: fees.get(g) ?? undefined },
      create: { clubId: club.id, branchId: branchIds.get(branch)!, name: g, monthlyFee: fees.get(g) ?? "0" },
    });
    groupIds.set(g, grp.id);
  }

  // Sporcular
  const memberIds = new Map<string, string>();
  for (const m of members) {
    const { branch, group, ...rest } = m;
    const fields = { ...rest, monthlyFee: memberFees.get(m.externalId) ?? null };
    const row = await db.member.upsert({
      where: { externalId: m.externalId },
      update: { ...fields, branchId: branchIds.get(branch)!, groupId: group ? groupIds.get(group)! : null },
      create: { ...fields, clubId: club.id, branchId: branchIds.get(branch)!, groupId: group ? groupIds.get(group)! : null },
    });
    memberIds.set(m.externalId, row.id);
  }

  // Veliler (giriş hesapları)
  const { parents, withoutEmail } = planParents(rawMembers);
  let parentsCreated = 0;
  let parentsSkipped = 0;
  for (const p of parents) {
    const existing = await db.user.findUnique({ where: { email: p.email } });
    if (existing && (existing.clubId !== club.id || existing.role !== "PARENT")) {
      parentsSkipped++;
      continue;
    }
    const user = existing ?? (parentsCreated++, await db.user.create({
      data: { clubId: club.id, email: p.email, name: p.name, phone: p.phone, role: "PARENT", passwordHash: null },
    }));
    for (const link of p.members) {
      const memberId = memberIds.get(link.externalId)!;
      await db.guardian.upsert({
        where: { userId_memberId: { userId: user.id, memberId } },
        update: {},
        create: { userId: user.id, memberId, relation: link.relation },
      });
    }
  }

  // Borçlar ve ödemeler
  const usedPeriods = new Set(
    (await db.invoice.findMany({ where: { clubId: club.id, period: { not: null } }, select: { memberId: true, type: true, period: true, externalId: true } }))
      .filter((i) => !i.externalId)
      .map((i) => `${i.memberId}|${i.type}|${i.period}`),
  );
  let paid = 0;
  for (const inv of invoices) {
    const memberId = memberIds.get(inv.memberExternalId)!;
    let period = inv.period;
    if (period) {
      const key = `${memberId}|${inv.type}|${period}`;
      if (usedPeriods.has(key)) period = null;
      else usedPeriods.add(key);
    }
    let paymentId: string | null = null;
    if (inv.status === "PAID") {
      const pay = await db.payment.upsert({
        where: { externalId: inv.externalId },
        update: { amount: inv.amount, method: inv.method, completedAt: inv.paidAt },
        create: {
          externalId: inv.externalId, clubId: club.id, amount: inv.amount, method: inv.method,
          status: "SUCCEEDED", provider: "clubon", completedAt: inv.paidAt,
        },
      });
      paymentId = pay.id;
      paid++;
    }
    const fields = {
      type: inv.type, description: inv.description, amount: inv.amount, dueDate: inv.dueDate,
      status: inv.status, paidAt: inv.paidAt, paymentId,
    };
    await db.invoice.upsert({
      where: { externalId: inv.externalId },
      update: fields,
      create: { ...fields, externalId: inv.externalId, clubId: club.id, memberId, period },
    });
  }

  console.log(`Şube: ${branchIds.size}, grup: ${groupIds.size}`);
  console.log(`Sporcu: ${members.length} (aktif ${members.filter((m) => m.status === "ACTIVE").length})`);
  console.log(`Veli hesabı: ${parents.length} (${parentsCreated} yeni, ${parentsSkipped} atlandı), e-postası olmayan sporcu: ${withoutEmail}`);
  console.log(`Borç kaydı: ${invoices.length} (${paid} ödenmiş, ${invoices.filter((i) => i.status === "OPEN").length} açık, ${invoices.filter((i) => i.status === "CANCELLED").length} iptal), yinelenen ${data.payments.length - rawPayments.length} kayıt atlandı`);
}

main().finally(() => db.$disconnect());
