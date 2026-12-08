import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireUser, STAFF_ROLES } from "@/lib/auth";
import { dayKey, fmtDay, fmtTime, kindOf, hoursAgo } from "@/lib/events";
import { deleteEvent } from "../actions";
import { EventForm } from "./event-form";

export const metadata: Metadata = { title: "Takvim" };

export default async function CalendarPage() {
  const user = await requireUser(STAFF_ROLES);
  const from = hoursAgo(24);
  const [branches, events] = await Promise.all([
    db.branch.findMany({ where: { clubId: user.clubId }, orderBy: { name: "asc" } }),
    db.event.findMany({ where: { clubId: user.clubId, startsAt: { gte: from } }, include: { branch: true }, orderBy: { startsAt: "asc" }, take: 200 }),
  ]);
  const days = new Map<string, typeof events>();
  for (const e of events) days.set(dayKey(e.startsAt), [...(days.get(dayKey(e.startsAt)) ?? []), e]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Takvim</h1>
        <p className="text-sm text-slate-500">Buraya eklenenler veli portalının Takvim bölümünde görünür (şube seçildiyse yalnızca o şubenin velilerine).</p>
      </div>
      <EventForm branches={branches.map((b) => ({ id: b.id, name: b.name }))} />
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
                      <p className="font-semibold">{e.title}</p>
                      <p className="text-sm text-slate-500">
                        {[fmtTime(e.startsAt), e.branch?.name ?? "Tüm şubeler", e.location, e.note].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <form action={deleteEvent.bind(null, e.id)}><button className="text-sm text-slate-400 hover:text-accent-500">Sil</button></form>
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
