import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser, STAFF_ROLES } from "@/lib/auth";
import { memberBalances } from "@/lib/balance";
import { MemberSearch } from "../tahsilat/member-search";

export const metadata: Metadata = { title: "Cari Döküm" };
const tl = (k: number) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(Math.abs(k) / 100);

/** Sporcu seç → cari hesap dökümünü Excel indir (Serkan 2026-12-12). */
export default async function CariPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser(STAFF_ROLES);
  const sp = await searchParams;
  const id = typeof sp.sporcu === "string" ? sp.sporcu : "";
  const [members, balances] = await Promise.all([
    db.member.findMany({ where: { clubId: user.clubId }, include: { branch: true, group: true }, orderBy: [{ firstName: "asc" }, { lastName: "asc" }] }),
    memberBalances(user.clubId),
  ]);
  const bal = (x: string) => balances.get(x)?.balance ?? 0;
  const m = members.find((x) => x.id === id);
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">📊 Cari Döküm</h1>
        <p className="text-sm text-white/80">Sporcuyu seçin; borçları, ödemeleri ve yürüyen bakiyesi Excel olarak iner.</p>
      </div>
      {m && (
        <section className="card flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-lg font-bold">{m.firstName} {m.lastName}</p>
            <p className={`text-sm font-semibold ${bal(m.id) < 0 ? "text-rose-700" : bal(m.id) > 0 ? "text-emerald-700" : "text-slate-600"}`}>
              Bakiye {bal(m.id) < 0 ? "−" : bal(m.id) > 0 ? "+" : ""}{tl(bal(m.id))}
            </p>
          </div>
          <a href={`/panel/uyeler/${m.id}/cari`} className="btn-primary h-10 rounded-xl px-4 text-sm">⬇ Excel indir</a>
          <Link href={`/panel/uyeler/${m.id}#borclar`} className="btn-secondary h-10 rounded-xl px-4 text-sm">Sporcu sayfası</Link>
        </section>
      )}
      <MemberSearch base="/panel/cari" query="" accent="hover:border-brand-600"
        members={members.map((x) => ({ id: x.id, name: `${x.firstName} ${x.lastName}`, branch: x.branch.name, group: x.group?.name ?? "", balance: bal(x.id) }))} />
    </div>
  );
}
