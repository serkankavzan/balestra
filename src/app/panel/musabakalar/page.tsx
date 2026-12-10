import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { PANEL_ROLES, requireUser, trainerScope } from "@/lib/auth";
import { fmtDay, hoursAgo, seriesOf } from "@/lib/events";
import { cityColor } from "@/lib/branch-color";
import { MemberAvatar } from "@/components/member-avatar";

export const metadata: Metadata = { title: "Gidilecek Müsabakalar" };

export default async function CompetitionsPage({ searchParams }: PageProps<"/panel/musabakalar">) {
  const user = await requireUser(PANEL_ROLES);
  const scope = await trainerScope(user);
  const sp = await searchParams;
  const past = sp.gecmis === "1";
  const memberWhere = { status: "ACTIVE" as const, ...(scope?.branchId ? { branchId: scope.branchId } : {}) };
  const events = await db.event.findMany({
    where: {
      clubId: user.clubId,
      kind: "MUSABAKA",
      ...(past ? { startsAt: { lt: hoursAgo(24) } } : { OR: [{ startsAt: { gte: hoursAgo(24) } }, { endDate: { gte: new Date() } }] }),
      registrations: { some: { member: memberWhere } },
    },
    include: {
      registrations: {
        where: { member: memberWhere },
        include: { member: { include: { branch: true, group: true, guardians: { include: { user: true } } } } },
      },
    },
    orderBy: { startsAt: past ? "desc" : "asc" },
    take: 100,
  });
  // Müsabakaya göre süzme (Serkan 2026-12-10): Tümü = her müsabaka altında sporcuları alt alta
  const pick = typeof sp.m === "string" ? sp.m : "";
  const shown = pick ? events.filter((e) => e.id === pick) : events;
  const base = past ? "/panel/musabakalar?gecmis=1" : "/panel/musabakalar";
  const withM = (id: string) => `/panel/musabakalar?${past ? "gecmis=1&" : ""}m=${id}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Gidilecek Müsabakalar</h1>
          <p className="text-slate-500">Velilerin takvimde “Katılıyorum” dediği müsabakalar{scope ? " (şubeniz)" : ""}. Üstten müsabaka seçerek süzebilirsiniz; her müsabakanın altında gidecek sporcular alt alta listelenir.</p>
        </div>
        <Link href={past ? "/panel/musabakalar" : "/panel/musabakalar?gecmis=1"} className="btn-secondary h-11 rounded-xl text-sm">{past ? "Yaklaşanlar" : "Geçmiş müsabakalar"}</Link>
      </div>
      {events.length > 1 && (
        <div className="-mx-4 overflow-x-auto px-4 pb-1">
          <div className="flex gap-2">
            <Link href={base} scroll={false}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${!pick ? "bg-slate-900 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200"}`}>
              Tümü ({events.reduce((t, e) => t + e.registrations.length, 0)} sporcu)
            </Link>
            {events.map((e) => (
              <Link key={e.id} href={pick === e.id ? base : withM(e.id)} scroll={false}
                className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${pick === e.id ? "bg-amber-500 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200"}`}>
                <span className="max-w-56 truncate">{e.title}</span>
                <span className={`rounded-full px-1.5 text-xs ${pick === e.id ? "bg-white/30" : "bg-amber-100 text-amber-800"}`}>{e.registrations.length}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
      {events.length === 0 && <p className="card text-slate-500">{past ? "Geçmiş kayıt yok." : "Henüz katılım işaretlenmiş müsabaka yok."}</p>}
      <div className="space-y-3">
        {shown.map((e) => {
          const isOpen = true;
          const s = seriesOf(e.series);
          const byBranch = new Map<string, number>();
          for (const r of e.registrations) byBranch.set(r.member.branch.name, (byBranch.get(r.member.branch.name) ?? 0) + 1);
          return (
            <section key={e.id} className="card space-y-3">
              <Link href={pick ? base : withM(e.id)} scroll={false} className="flex flex-wrap items-center gap-3">
                <span className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-amber-500 font-black text-white">
                  <span className="text-xl leading-none">{e.registrations.length}</span><span className="text-[10px] font-semibold">sporcu</span>
                </span>
                <div className="min-w-48 flex-1">
                  <p className="text-lg font-bold leading-tight">
                    {e.title}
                    {s && <span className={`ml-2 rounded-full px-2 py-0.5 align-middle text-xs font-semibold text-white ${s.color}`}>{s.label}</span>}
                  </p>
                  <p className="text-sm text-slate-500">{fmtDay(e.startsAt)}{e.endDate ? ` → ${fmtDay(e.endDate)}` : ""}{e.location ? ` · ${e.location}` : ""}{e.ageGroup ? ` · ${e.ageGroup}` : ""}</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {[...byBranch.entries()].map(([b, n]) => <span key={b} className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${cityColor(b).soft}`}>{b}: {n}</span>)}
                  </div>
                </div>
                <span className="text-xs font-semibold text-slate-400">{pick ? "Tümünü göster" : "Sadece bunu göster ›"}</span>
              </Link>
              {isOpen && (
                <ul className="divide-y divide-slate-100 border-t border-slate-100">
                  {e.registrations
                    .sort((a, b) => a.member.firstName.localeCompare(b.member.firstName, "tr"))
                    .map((r) => (
                      <li key={r.id} className="flex items-center gap-3 py-2">
                        <MemberAvatar member={r.member} size={40} branch={r.member.branch.name} />
                        <div className="flex-1">
                          <p className="font-semibold">{r.member.firstName} {r.member.lastName}</p>
                          <p className="text-sm text-slate-500">
                            <span className={cityColor(r.member.branch.name).text}>{r.member.group?.name ?? r.member.branch.name}</span>
                            {r.member.guardians.length > 0 && ` · Veli: ${r.member.guardians.map((g) => `${g.user.name}${g.user.phone ? ` (${g.user.phone})` : ""}`).join(", ")}`}
                          </p>
                        </div>
                      </li>
                    ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
