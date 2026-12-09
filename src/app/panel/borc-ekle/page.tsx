import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireUser, STAFF_ROLES } from "@/lib/auth";
import { memberBalances } from "@/lib/balance";
import { getCatalog } from "@/lib/catalog-server";
import { cityColor } from "@/lib/branch-color";
import { fmtDate, money } from "@/components/format";
import { ChargePicker } from "../uyeler/[id]/charge-picker";
import { MemberSearch } from "../tahsilat/member-search";

export const metadata: Metadata = { title: "Borç Ekle" };

const tl = (k: number) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(Math.abs(k) / 100);

export default async function AddChargePage({ searchParams }: PageProps<"/panel/borc-ekle">) {
  const user = await requireUser(STAFF_ROLES);
  const sp = await searchParams;
  const memberId = typeof sp.sporcu === "string" ? sp.sporcu : "";
  const [members, balances] = await Promise.all([
    db.member.findMany({ where: { clubId: user.clubId, status: "ACTIVE" }, include: { branch: true, group: true }, orderBy: [{ firstName: "asc" }, { lastName: "asc" }] }),
    memberBalances(user.clubId),
  ]);
  const bal = (id: string) => balances.get(id)?.balance ?? 0;
  const member = members.find((m) => m.id === memberId);

  if (!member) {
    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-bold">Borç Ekle</h1>
          <p className="text-slate-500">Sporcuyu seçin, sonra borç türünü seçip tutarı yazın: Geçmişe Ait Borç (ör. 2026&apos;dan kalan), Aidat, Harcırah, Özel Ders, Kıyafet, Ekipman.</p>
        </div>
        <MemberSearch base="/panel/borc-ekle" accent="hover:border-rose-600" query=""
          members={members.map((m) => ({ id: m.id, name: `${m.firstName} ${m.lastName}`, branch: m.branch.name, group: m.group?.name ?? "", balance: bal(m.id) }))} />
      </div>
    );
  }

  const [catalog, open] = await Promise.all([
    getCatalog(user.clubId),
    db.invoice.findMany({ where: { memberId: member.id, status: "OPEN" }, orderBy: { dueDate: "asc" } }),
  ]);
  const now = new Date();
  const b = bal(member.id);

  return (
    <div className="space-y-5">
      <div>
        <a href="/panel/borc-ekle" className="text-sm text-brand-700">‹ Başka sporcu seç</a>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">{member.firstName} {member.lastName}</h1>
          {b !== 0 && (
            <span className={`rounded-full px-3 py-1 text-sm font-semibold ${b < 0 ? "bg-rose-100 text-rose-800" : "bg-emerald-100 text-emerald-800"}`}>
              {b < 0 ? "Borç −" : "Alacak +"}{tl(b)}
            </span>
          )}
        </div>
        <p className={`text-sm ${cityColor(member.branch.name).text}`}>{member.group?.name ?? member.branch.name}</p>
      </div>

      <ChargePicker
        memberId={member.id}
        items={catalog.map((c) => ({ category: c.category, name: c.name, price: c.price?.toString() ?? null }))}
        monthlyFee={(member.monthlyFee ?? member.group?.monthlyFee)?.toString() ?? null}
        year={now.getUTCFullYear()}
        month={now.getUTCMonth() + 1}
      />

      <section className="card space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Açık borçları</h2>
          <div className="flex gap-2">
            <a href={`/panel/tahsilat?sporcu=${member.id}`} className="rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white">Tahsilat Gir</a>
            <a href={`/panel/uyeler/${member.id}`} className="rounded-full bg-white px-4 py-2 text-sm font-semibold ring-1 ring-slate-300">Sporcu sayfası</a>
          </div>
        </div>
        {open.length === 0 ? (
          <p className="text-sm text-slate-500">Açık borç yok.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm">
            {open.map((i) => (
              <li key={i.id} className="flex justify-between gap-3 py-2">
                <span>{i.description}<span className="text-slate-400"> · {fmtDate(i.dueDate)}</span></span>
                <b>{money(i.amount)}</b>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
