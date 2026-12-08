import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser, STAFF_ROLES } from "@/lib/auth";
import { fromKurus, periodOf, startOfDayUTC, sumKurus } from "@/lib/billing";
import { fmtDate, money } from "@/components/format";

export default async function Dashboard() {
  const user = await requireUser(STAFF_ROLES);
  const today = startOfDayUTC(new Date());
  const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  const monthEnd = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0));

  const [activeMembers, totalMembers, open, overdue, collected, recent] = await Promise.all([
    db.member.count({ where: { clubId: user.clubId, status: "ACTIVE" } }),
    db.member.count({ where: { clubId: user.clubId } }),
    db.invoice.findMany({ where: { clubId: user.clubId, status: "OPEN", dueDate: { lte: monthEnd } }, select: { amount: true } }),
    db.invoice.findMany({
      where: { clubId: user.clubId, status: "OPEN", dueDate: { lt: today } },
      include: { member: true },
      orderBy: { dueDate: "asc" },
    }),
    db.payment.findMany({
      where: { clubId: user.clubId, status: "SUCCEEDED", completedAt: { gte: monthStart } },
      select: { amount: true },
    }),
    db.payment.findMany({
      where: { clubId: user.clubId, status: "SUCCEEDED" },
      include: { invoices: { include: { member: true } }, paidBy: true },
      orderBy: { completedAt: "desc" },
      take: 8,
    }),
  ]);

  const stats = [
    { label: "Aktif üye", value: `${activeMembers} / ${totalMembers}` },
    { label: "Bu ay dahil açık borç", value: money(fromKurus(sumKurus(open.map((o) => o.amount)))) },
    { label: "Gecikmiş borç", value: `${overdue.length} · ${money(fromKurus(sumKurus(overdue.map((o) => o.amount))))}`, alert: overdue.length > 0 },
    { label: `Bu ay tahsilat (${periodOf(today)})`, value: money(fromKurus(sumKurus(collected.map((c) => c.amount)))) },
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Ana Sayfa</h1>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="card">
            <p className="text-xs font-medium uppercase text-slate-500">{s.label}</p>
            <p className={`mt-1 text-xl font-semibold ${s.alert ? "text-accent-500" : ""}`}>{s.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Gecikmiş ödemeler</h2>
            <Link href="/panel/aidatlar?durum=gecikmis" className="text-sm text-brand-600">Tümü</Link>
          </div>
          {overdue.length === 0 ? (
            <p className="text-sm text-slate-500">Gecikmiş ödeme yok.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {overdue.slice(0, 8).map((i) => (
                <li key={i.id} className="flex items-center justify-between py-2 text-sm">
                  <Link href={`/panel/uyeler/${i.memberId}`} className="hover:text-brand-600">
                    {i.member.firstName} {i.member.lastName}
                    <span className="block text-xs text-slate-500">{i.description ?? i.type} · son gün {fmtDate(i.dueDate)}</span>
                  </Link>
                  <span className="font-medium">{money(i.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <h2 className="mb-3 font-semibold">Son ödemeler</h2>
          {recent.length === 0 ? (
            <p className="text-sm text-slate-500">Henüz ödeme yok.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recent.map((p) => (
                <li key={p.id} className="flex items-center justify-between py-2 text-sm">
                  <span>
                    {[...new Set(p.invoices.map((i) => `${i.member.firstName} ${i.member.lastName}`))].join(", ") || "-"}
                    <span className="block text-xs text-slate-500">
                      {fmtDate(p.completedAt)} · {p.method === "CARD" ? "Kart (online)" : p.method === "CASH" ? "Nakit" : "Havale"}
                    </span>
                  </span>
                  <span className="font-medium text-emerald-700">{money(p.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
