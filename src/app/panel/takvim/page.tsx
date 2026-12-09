import type { Metadata } from "next";
import { db } from "@/lib/db";
import { PANEL_ROLES, requireUser, trainerScope } from "@/lib/auth";
import { dayKey, fmtDay, fmtTime, kindOf, hoursAgo, seriesOf } from "@/lib/events";
import { deleteEvent, removeRegistration } from "../actions";
import { EventForm } from "./event-form";

export const metadata: Metadata = { title: "Takvim" };

export default async function CalendarPage() {
  const user = await requireUser(PANEL_ROLES);
  const scope = await trainerScope(user);
  const canEdit = !scope;
  const from = hoursAgo(24);
  const branchFilter = scope?.branchId ? { OR: [{ branchId: null }, { branchId: scope.branchId }] } : {};
  const [branches, events] = await Promise.all([
    db.branch.findMany({ where: { clubId: user.clubId }, orderBy: { name: "asc" } }),
    db.event.findMany({ where: { clubId: user.clubId, startsAt: { gte: from }, ...branchFilter, ...(scope ? { memberId: null } : {}) }, include: { branch: true, member: true, registrations: { include: { member: true } } }, orderBy: { startsAt: "asc" }, take: 200 }),
  ]);
  const days = new Map<string, typeof events>();
  for (const e of events) days.set(dayKey(e.startsAt), [...(days.get(dayKey(e.startsAt)) ?? []), e]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Takvim</h1>
        <p className="text-sm text-slate-500">Buraya eklenenler veli portalının Takvim bölümünde görünür (şube seçildiyse yalnızca o şubenin velilerine).</p>
      </div>
      {canEdit && <EventForm branches={branches.map((b) => ({ id: b.id, name: b.name }))} />}
      <section className="space-y-4">
        {events.length === 0 && <p className="card text-center text-slate-500">Yaklaşan etkinlik yok.</p>}
        {[...days.entries()].map(([k, list]) => (
          <div key={k}>
            <h2 className="mb-2 font-semibold capitalize">{fmtDay(list[0].startsAt)}</h2>
            <div className="space-y-2">
              {list.map((e) => {
                const kind = kindOf(e.kind);
                return (
                  <div key={e.id} className="card flex items-center gap-4">
                    <span className={`rounded-xl px-3 py-1 text-sm font-semibold text-white ${kind.color}`}>{kind.label}</span>
                    <div className="flex-1">
                      <p className="font-semibold">
                        {e.title}
                        {e.series && <span className={`ml-2 rounded-full px-2 py-0.5 text-xs font-semibold text-white ${seriesOf(e.series)?.color ?? "bg-orange-500"}`}>{seriesOf(e.series)?.label}</span>}
                        {e.scope && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">{e.scope === "ULUSLARARASI" ? "Uluslararası" : "Ulusal"}</span>}
                        {e.ageGroup && <span className="ml-2 text-xs text-slate-500">{e.ageGroup}</span>}
                      </p>
                      <p className="text-sm text-slate-500">
                        {[e.endDate ? `→ ${fmtDay(e.endDate)}` : null, fmtTime(e.startsAt), e.member ? `${e.member.firstName} ${e.member.lastName}` : e.branch?.name ?? "Tüm şubeler", e.location, e.note].filter(Boolean).join(" · ")}
                      </p>
                      {e.kind === "MUSABAKA" && (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-sm">
                          <b>{e.registrations.length} sporcu gidiyor</b>
                          {e.registrations.map((r) => (
                            <span key={r.id} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5">
                              {r.member.firstName} {r.member.lastName}
                              {canEdit && <form action={removeRegistration.bind(null, r.id)}><button className="text-slate-400 hover:text-accent-500" aria-label="Çıkar">✕</button></form>}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    {canEdit && <form action={deleteEvent.bind(null, e.id)}><button className="text-sm text-slate-400 hover:text-accent-500">Sil</button></form>}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
