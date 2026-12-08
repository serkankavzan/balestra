/**
 * ClubON dışa aktarımını veritabanına yazar. Hem komut satırından hem panelden kullanılır.
 * Tekrar çalıştırılabilir: kayıtlar ClubON kimliğine (externalId) göre güncellenir.
 */
import type { PrismaClient } from "@/generated/prisma/client";
import {
  branchCity, inferGroupFees, latestMemberFees, mapMember, mapPayment, planParents, type ClubOnExport,
} from "./clubon";

export type ImportSummary = {
  branches: number;
  groups: number;
  members: number;
  activeMembers: number;
  parents: number;
  parentsCreated: number;
  parentsSkipped: number;
  membersWithoutEmail: number;
  invoices: number;
  paid: number;
  open: number;
  cancelled: number;
  duplicatesSkipped: number;
};

/** Sınırlı eşzamanlılıkla çalıştırır (uzak veritabanında hız için). */
async function eachLimit<T>(items: T[], limit: number, fn: (item: T) => Promise<void>) {
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) await fn(items[i++]);
  });
  await Promise.all(workers);
}

export function parseClubOnExport(text: string): ClubOnExport {
  const data = JSON.parse(text) as ClubOnExport;
  if (!data?.members?.data || !Array.isArray(data.members.data) || !Array.isArray(data.payments)) {
    throw new Error("Dosya ClubON dışa aktarım biçiminde değil");
  }
  return data;
}

export async function importClubOn(db: PrismaClient, clubId: string, data: ClubOnExport): Promise<ImportSummary> {
  const rawMembers = data.members.data;
  const members = rawMembers.map(mapMember);
  const seen = new Set<string>();
  const rawPayments = data.payments.filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
  const groupNames = new Set(members.map((m) => m.group).filter((g): g is string => Boolean(g)).map((g) => g.toLocaleUpperCase("tr-TR")));
  const invoices = rawPayments.map((p) => mapPayment(p, groupNames));
  const fees = inferGroupFees(members, invoices);
  const memberFees = latestMemberFees(invoices);

  const branchIds = new Map<string, string>();
  for (const name of new Set(members.map((m) => m.branch))) {
    const b = await db.branch.upsert({
      where: { clubId_name: { clubId, name } },
      update: {},
      create: { clubId, name, city: branchCity(name) },
    });
    branchIds.set(name, b.id);
  }

  const groupIds = new Map<string, string>();
  for (const g of new Set(members.map((m) => m.group).filter((x): x is string => Boolean(x)))) {
    const counts = new Map<string, number>();
    for (const m of members.filter((x) => x.group === g)) counts.set(m.branch, (counts.get(m.branch) ?? 0) + 1);
    const branch = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const grp = await db.trainingGroup.upsert({
      where: { clubId_name: { clubId, name: g } },
      update: { monthlyFee: fees.get(g) ?? undefined },
      create: { clubId, branchId: branchIds.get(branch)!, name: g, monthlyFee: fees.get(g) ?? "0" },
    });
    groupIds.set(g, grp.id);
  }

  const memberIds = new Map<string, string>();
  await eachLimit(members, 8, async (m) => {
    const { branch, group, ...rest } = m;
    const fields = {
      ...rest,
      monthlyFee: memberFees.get(m.externalId) ?? null,
      branchId: branchIds.get(branch)!,
      groupId: group ? groupIds.get(group)! : null,
    };
    const row = await db.member.upsert({
      where: { externalId: m.externalId },
      update: fields,
      create: { ...fields, clubId },
    });
    memberIds.set(m.externalId, row.id);
  });

  const { parents, withoutEmail } = planParents(rawMembers);
  let parentsCreated = 0;
  let parentsSkipped = 0;
  await eachLimit(parents, 8, async (p) => {
    let user = await db.user.findUnique({ where: { email: p.email } });
    if (user && (user.clubId !== clubId || user.role !== "PARENT")) {
      parentsSkipped++;
      return;
    }
    if (!user) {
      user = await db.user.create({
        data: { clubId, email: p.email, name: p.name, phone: p.phone, role: "PARENT", passwordHash: null },
      });
      parentsCreated++;
    }
    for (const link of p.members) {
      const memberId = memberIds.get(link.externalId)!;
      await db.guardian.upsert({
        where: { userId_memberId: { userId: user.id, memberId } },
        update: {},
        create: { userId: user.id, memberId, relation: link.relation },
      });
    }
  });

  // Aynı üye + tür + dönem için tek kayıt dönem taşır (benzersizlik kuralı)
  const existing = await db.invoice.findMany({
    where: { clubId, period: { not: null } },
    select: { memberId: true, type: true, period: true, externalId: true },
  });
  const periodOwner = new Map(existing.map((i) => [`${i.memberId}|${i.type}|${i.period}`, i.externalId]));
  const planned = invoices.map((inv) => {
    const memberId = memberIds.get(inv.memberExternalId)!;
    let period = inv.period;
    if (period) {
      const key = `${memberId}|${inv.type}|${period}`;
      const owner = periodOwner.get(key);
      if (owner !== undefined && owner !== inv.externalId) period = null;
      else periodOwner.set(key, inv.externalId);
    }
    return { inv, memberId, period };
  });

  await eachLimit(planned, 8, async ({ inv, memberId, period }) => {
    let paymentId: string | null = null;
    if (inv.status === "PAID") {
      const pay = await db.payment.upsert({
        where: { externalId: inv.externalId },
        update: { amount: inv.amount, method: inv.method, completedAt: inv.paidAt },
        create: {
          externalId: inv.externalId, clubId, amount: inv.amount, method: inv.method,
          status: "SUCCEEDED", provider: "clubon", completedAt: inv.paidAt,
        },
      });
      paymentId = pay.id;
    }
    const fields = {
      type: inv.type, description: inv.description, amount: inv.amount, dueDate: inv.dueDate,
      status: inv.status, paidAt: inv.paidAt, paymentId,
    };
    await db.invoice.upsert({
      where: { externalId: inv.externalId },
      update: fields,
      create: { ...fields, externalId: inv.externalId, clubId, memberId, period },
    });
  });

  return {
    branches: branchIds.size,
    groups: groupIds.size,
    members: members.length,
    activeMembers: members.filter((m) => m.status === "ACTIVE").length,
    parents: parents.length,
    parentsCreated,
    parentsSkipped,
    membersWithoutEmail: withoutEmail,
    invoices: invoices.length,
    paid: invoices.filter((i) => i.status === "PAID").length,
    open: invoices.filter((i) => i.status === "OPEN").length,
    cancelled: invoices.filter((i) => i.status === "CANCELLED").length,
    duplicatesSkipped: data.payments.length - rawPayments.length,
  };
}
