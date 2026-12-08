import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { dayKey, fmtDay, fmtTime, hoursAgo, kindOf } from "@/lib/events";

export const metadata: Metadata = { title: "Takvim" };

export default async function ParentCalendar() {
  const user = await requireUser(["PARENT"]);
  const children = await db.member.findMany({
    where: { status: "ACTIVE", guardians: { some: { userId: user.id } } },
    select: { branchId: true },
  });
  const branchIds = [...new Set(children.map((c) => c.branchId))];
  const since = hoursAgo(12);
  const events = await db.event.findMany({
    where: { clubId: user.clubId, startsAt: { gte: since }, OR: [{ branchId: null }, { branchId: { in: branchIds } }] },
    include: { branch: true },
    orderBy: { startsAt: "asc" },
    take: 100,
  });
  const days = new Map<string, typeof events>();
  for (const e of events) {
    const k = dayKey(e.startsAt);
    days.set(k, [...(days.get(k) ?? []), e]);
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Takvim</h1>
      {events.length === 0 ? (
        <div className="card text-center text-sm text-slate-500">Yaklaşan etkinlik yok. Kulüp yeni etkinlik eklediğinde burada görünecek.</div>
      ) : (
        [...days.values()].map((list) => (
          <section key={dayKey(list[0].startsAt)} className="space-y-2">
            <h2 className="text-sm font-semibold capitalize text-slate-600">{fmtDay(list[0].startsAt)}</h2>
            {list.map((e) => {
              const k = kindOf(e.kind);
              return (
                <div key={e.id} className="card flex gap-3">
                  <span className={`w-2 shrink-0 rounded-full ${k.color}`} />
                  <div className="flex-1">
                    <p className="font-semibold">{e.title}</p>
                    <p className="text-sm text-slate-600">
                      {k.label}{fmtTime(e.startsAt) ? ` · ${fmtTime(e.startsAt)}` : ""}{e.branch ? ` · ${e.branch.name}` : ""}
                    </p>
                    {e.location && <p className="text-sm text-slate-500">📍 {e.location}</p>}
                    {e.note && <p className="mt-1 text-sm text-slate-500">{e.note}</p>}
                  </div>
                </div>
              );
            })}
          </section>
        ))
      )}
    </div>
  );
}
