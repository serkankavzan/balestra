import { db } from "@/lib/db";
import { planMonthlyDues, sumKurus } from "@/lib/billing";

async function planFor(clubId: string, period: string) {
  const members = await db.member.findMany({ where: { clubId }, include: { group: true } });
  const billed = await db.invoice.findMany({
    // Herhangi bir aidat/grup ücreti kaydı o dönem için varsa tekrar oluşturulmaz
    where: { clubId, period, status: { not: "CANCELLED" } },
    select: { memberId: true },
  });
  const plan = planMonthlyDues(
    members.map((m) => ({
      memberId: m.id,
      status: m.status,
      startDate: m.startDate,
      endDate: m.endDate,
      group: m.group ? { name: m.group.name, monthlyFee: m.group.monthlyFee } : null,
      monthlyFee: m.monthlyFee,
    })),
    period,
    new Set(billed.map((b) => b.memberId)),
  );
  return { plan, members, billedCount: new Set(billed.map((b) => b.memberId)).size };
}

/** Tuşa basmadan önce gösterilecek özet: kaç sporcuya, toplam ne kadar yazılacak. */
export async function previewMonthlyDues(clubId: string, period: string) {
  const { plan, members, billedCount } = await planFor(clubId, period);
  const planned = new Set(plan.map((p) => p.memberId));
  const active = members.filter((m) => m.status === "ACTIVE");
  return {
    count: plan.length,
    total: sumKurus(plan.map((p) => p.amount)),
    billedCount,
    /** Sözleşme ücreti girilmemiş, grup ücretiyle yazılacak sporcular */
    noContractFee: active.filter((m) => planned.has(m.id) && m.monthlyFee == null).length,
    /** Grubu da sözleşme ücreti de olmadığı için aidat yazılamayacak aktif sporcular */
    skipped: active.filter((m) => !planned.has(m.id) && !m.group).length,
  };
}

/** Seçilen ay için aktif tüm sporculara aidat yazar. Aynı ay için tekrar çalıştırmak güvenlidir. */
export async function createMonthlyDues(clubId: string, period: string) {
  const { plan } = await planFor(clubId, period);
  const res = await db.invoice.createMany({
    data: plan.map((p) => ({
      clubId,
      memberId: p.memberId,
      type: "AİDAT",
      period: p.period,
      description: p.description,
      amount: p.amount,
      dueDate: p.dueDate,
    })),
    skipDuplicates: true,
  });
  return res.count;
}
