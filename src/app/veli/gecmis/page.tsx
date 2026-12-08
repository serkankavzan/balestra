import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtDate, money } from "@/components/format";

export const metadata: Metadata = { title: "Ödeme geçmişi" };

export default async function History() {
  const user = await requireUser(["PARENT"]);
  const invoices = await db.invoice.findMany({
    where: { status: "PAID", member: { status: "ACTIVE", guardians: { some: { userId: user.id } } } },
    include: { member: true, payment: true },
    orderBy: { paidAt: "desc" },
    take: 100,
  });
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Ödeme geçmişi</h1>
      <div className="card p-0">
        <ul className="divide-y divide-slate-100">
          {invoices.map((i) => (
            <li key={i.id} className="flex items-center justify-between px-4 py-3 text-sm">
              <span>
                {i.member.firstName} · {i.description ?? i.type}
                <span className="block text-xs text-slate-500">
                  {fmtDate(i.paidAt)} · {i.payment?.method === "CARD" ? "Online kart" : i.payment?.method === "CASH" ? "Nakit" : "Havale"}
                </span>
              </span>
              <span className="font-semibold text-emerald-700">{money(i.amount)}</span>
            </li>
          ))}
          {invoices.length === 0 && <li className="px-4 py-6 text-center text-sm text-slate-500">Henüz ödeme yok.</li>}
        </ul>
      </div>
    </div>
  );
}
