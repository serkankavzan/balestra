import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser, STAFF_ROLES } from "@/lib/auth";
import { KVKK_VERSION } from "@/lib/kvkk";

export const metadata: Metadata = { title: "KVKK Formları" };

/** Velilerin onayladığı KVKK formları (Serkan 2026-12-12). Onaylamayan veliler de listelenir. */
export default async function KvkkPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser(STAFF_ROLES);
  const sp = await searchParams;
  const open = typeof sp.form === "string" ? sp.form : "";
  const consents = await db.kvkkConsent.findMany({ where: { clubId: user.clubId }, orderBy: { createdAt: "desc" } });
  const shown = open ? await db.kvkkConsent.findFirst({ where: { id: open, clubId: user.clubId } }) : null;
  const pairs = await db.guardian.findMany({
    where: { member: { clubId: user.clubId, status: "ACTIVE" }, user: { role: "PARENT" } },
    include: { member: { select: { id: true, firstName: true, lastName: true } }, user: { select: { id: true, name: true } } },
  });
  const done = new Set(consents.filter((c) => c.version === KVKK_VERSION).map((c) => `${c.memberId}:${c.userId}`));
  const missing = pairs.filter((p) => !done.has(`${p.memberId}:${p.userId}`))
    .sort((a, b) => a.member.firstName.localeCompare(b.member.firstName, "tr"));
  const time = (d: Date) => d.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", dateStyle: "short", timeStyle: "short" });
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">🔏 KVKK Formları</h1>
        <p className="text-sm text-white/80">Veli, sporcunun bilgi ve belgelerini girmeden önce formu okuyup onaylar. Her sporcu için ayrı onay alınır.</p>
      </div>
      {shown && (
        <section className="card space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold">{shown.memberName} · veli {shown.parentName}</h2>
            <Link href="/panel/kvkk" className="text-sm text-brand-700">Kapat ✕</Link>
          </div>
          <p className="text-xs text-slate-600">Onay: {time(shown.createdAt)} · sürüm {shown.version}{shown.ip && ` · IP ${shown.ip}`}</p>
          <div className="whitespace-pre-line rounded-xl bg-slate-50 p-3 text-xs leading-relaxed ring-1 ring-slate-200">{shown.text}</div>
          <p className="text-sm font-semibold text-emerald-700">☑ Okudum, anladım ve onaylıyorum.</p>
        </section>
      )}
      <section className="card !p-0 overflow-hidden">
        <h2 className="bg-emerald-600 px-4 py-2 font-bold text-white">✅ Onaylananlar ({consents.length})</h2>
        <ul className="divide-y divide-slate-100 text-sm">
          {consents.map((c) => (
            <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_8rem_5rem] items-center gap-3 px-4 py-2">
              <Link href={`/panel/uyeler/${c.memberId}`} className="truncate font-semibold text-slate-900 hover:underline">{c.memberName}</Link>
              <span className="truncate text-slate-700">{c.parentName}</span>
              <span className="text-xs text-slate-600">{time(c.createdAt)}</span>
              <Link href={`/panel/kvkk?form=${c.id}`} className="text-right text-xs font-semibold text-brand-700">Formu gör</Link>
            </li>
          ))}
          {consents.length === 0 && <li className="px-4 py-3 text-slate-500">Henüz onaylayan veli yok.</li>}
        </ul>
      </section>
      <details className="card">
        <summary className="cursor-pointer font-semibold">⏳ Henüz onaylamayanlar ({missing.length})</summary>
        <ul className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          {missing.map((p) => (
            <li key={`${p.memberId}:${p.userId}`} className="flex justify-between gap-2">
              <Link href={`/panel/uyeler/${p.memberId}`} className="truncate text-brand-700">{p.member.firstName} {p.member.lastName}</Link>
              <span className="truncate text-slate-600">{p.user.name}</span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
