import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { dayKey, fmtDay, fmtTime, kindOf } from "@/lib/events";
import { addDays, isoDay, todayTR } from "@/lib/profile";
import { toggleGoing } from "../actions";

export const metadata: Metadata = { title: "Takvim" };

type Item = { key: string; time: string; title: string; sub: string; color: string };

const scopeLabel = (s: string | null) => (s === "ULUSLARARASI" ? "Uluslararası" : "Ulusal");

export default async function ParentCalendar({ searchParams }: PageProps<"/veli/takvim">) {
  const user = await requireUser(["PARENT"]);
  const sp = await searchParams;
  const tur = sp.tur === "ULUSAL" || sp.tur === "ULUSLARARASI" ? sp.tur : null;
  const today = todayTR();
  const horizon = addDays(today, 14);
  const children = await db.member.findMany({
    where: { status: "ACTIVE", guardians: { some: { userId: user.id } } },
    include: {
      group: true,
      registrations: { select: { eventId: true } },
      coachSlots: { where: { startsAt: { gte: today, lt: horizon } }, include: { coach: true } },
    },
    orderBy: { firstName: "asc" },
  });
  const branchIds = [...new Set(children.map((c) => c.branchId))];
  const since = new Date(today.getTime() - 3 * 3600_000); // TR gece yarısı
  const [competitions, clubEvents] = await Promise.all([
    db.event.findMany({
      where: { clubId: user.clubId, kind: "MUSABAKA", OR: [{ startsAt: { gte: since } }, { endDate: { gte: today } }] },
      orderBy: { startsAt: "asc" },
      take: 200,
    }),
    db.event.findMany({
      where: {
        clubId: user.clubId,
        kind: { not: "MUSABAKA" },
        startsAt: { gte: since, lt: horizon },
        OR: [{ memberId: null, branchId: null }, { memberId: null, branchId: { in: branchIds } }, { memberId: { in: children.map((c) => c.id) } }],
      },
      orderBy: { startsAt: "asc" },
    }),
  ]);
  const multi = children.length > 1;
  const goingIds = new Map<string, string[]>();
  for (const c of children) for (const r of c.registrations) goingIds.set(r.eventId, [...(goingIds.get(r.eventId) ?? []), c.id]);
  const mine = competitions.filter((e) => goingIds.has(e.id));

  // Önümüzdeki 14 gün
  const agenda = new Map<string, Item[]>();
  const push = (k: string, it: Item) => agenda.set(k, [...(agenda.get(k) ?? []), it]);
  for (let i = 0; i < 14; i++) {
    const d = addDays(today, i);
    const k = d.toISOString().slice(0, 10);
    for (const c of children) {
      if (c.trainingDays.includes(isoDay(d))) {
        push(k, { key: `t-${c.id}-${k}`, time: "", title: "Antrenman", sub: [multi ? c.firstName : null, c.group?.name].filter(Boolean).join(" · "), color: "bg-brand-600" });
      }
    }
    for (const e of mine) {
      const start = dayKey(e.startsAt);
      const end = e.endDate ? e.endDate.toISOString().slice(0, 10) : start;
      if (k >= start && k <= end) {
        const who = children.filter((c) => goingIds.get(e.id)?.includes(c.id)).map((c) => c.firstName).join(", ");
        push(k, { key: `m-${e.id}-${k}`, time: k === start ? fmtTime(e.startsAt) : "", title: e.title, sub: `Müsabaka${multi ? ` · ${who}` : ""}`, color: "bg-amber-500" });
      }
    }
  }
  for (const c of children) {
    for (const s of c.coachSlots) {
      push(dayKey(s.startsAt), { key: `s-${s.id}`, time: fmtTime(s.startsAt), title: "Özel ders", sub: [s.coach.name, multi ? c.firstName : null, `${s.durationMin} dk`].filter(Boolean).join(" · "), color: "bg-violet-600" });
    }
  }
  for (const e of clubEvents) {
    const k = kindOf(e.kind);
    push(dayKey(e.startsAt), { key: `e-${e.id}`, time: fmtTime(e.startsAt), title: e.title, sub: [k.label, e.location].filter(Boolean).join(" · "), color: k.color });
  }
  const agendaDays = [...agenda.entries()].filter(([k]) => k >= today.toISOString().slice(0, 10)).sort(([a], [b]) => a.localeCompare(b));
  const listed = tur ? competitions.filter((e) => e.scope === tur) : competitions;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">Takvim</h1>

      {mine.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">🏆 Gideceğim Müsabakalar</h2>
          {mine.map((e) => (
            <div key={e.id} className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-4">
              <p className="text-lg font-bold">{e.title}</p>
              <p className="text-sm text-slate-700">
                {fmtDay(e.startsAt)}{e.endDate && dayKey(e.startsAt) !== e.endDate.toISOString().slice(0, 10) ? ` – ${fmtDay(e.endDate)}` : ""}
                {fmtTime(e.startsAt) && ` · ${fmtTime(e.startsAt)}`}
              </p>
              <p className="text-sm text-slate-700">{scopeLabel(e.scope)}{e.location && ` · 📍 ${e.location}`}</p>
              {e.note && <p className="mt-1 text-sm text-slate-600">{e.note}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {children.filter((c) => goingIds.get(e.id)?.includes(c.id)).map((c) => (
                  <form key={c.id} action={toggleGoing.bind(null, e.id, c.id)}>
                    <button className="h-10 rounded-xl bg-white px-3 text-sm font-medium text-slate-600 ring-1 ring-slate-200">
                      {multi ? `${c.firstName}: ` : ""}Vazgeç
                    </button>
                  </form>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Önümüzdeki 2 hafta</h2>
        {agendaDays.length === 0 && <p className="card text-sm text-slate-500">Bu iki haftada kayıtlı antrenman veya etkinlik yok.</p>}
        {agendaDays.map(([k, items]) => (
          <div key={k}>
            <h3 className="mb-1 text-sm font-semibold capitalize text-slate-600">{fmtDay(new Date(k + "T12:00:00Z"))}</h3>
            <div className="space-y-1.5">
              {items.sort((a, b) => a.time.localeCompare(b.time)).map((it) => (
                <div key={it.key} className="flex items-center gap-3 rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200">
                  <span className={`h-9 w-1.5 rounded-full ${it.color}`} />
                  <div className="flex-1">
                    <p className="font-semibold">{it.title}</p>
                    {it.sub && <p className="text-xs text-slate-500">{it.sub}</p>}
                  </div>
                  {it.time && <span className="font-semibold text-slate-700">{it.time}</span>}
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Tüm Müsabakalar</h2>
        <div className="flex gap-2">
          {[[null, "Tümü"], ["ULUSAL", "Ulusal"], ["ULUSLARARASI", "Uluslararası"]].map(([v, l]) => (
            <Link key={l} href={v ? `/veli/takvim?tur=${v}` : "/veli/takvim"} className={`flex-1 rounded-xl py-2.5 text-center text-sm font-semibold ${tur === v ? "bg-amber-500 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}>{l}</Link>
          ))}
        </div>
        {listed.length === 0 && <p className="card text-sm text-slate-500">Henüz müsabaka eklenmedi.</p>}
        {listed.map((e) => (
          <div key={e.id} className="card space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold">{e.title}</p>
                <p className="text-sm text-slate-600">
                  {fmtDay(e.startsAt)}{e.endDate && dayKey(e.startsAt) !== e.endDate.toISOString().slice(0, 10) ? ` – ${fmtDay(e.endDate)}` : ""}
                  {e.location && ` · ${e.location}`}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">{scopeLabel(e.scope)}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {children.map((c) => {
                const going = goingIds.get(e.id)?.includes(c.id);
                return (
                  <form key={c.id} action={toggleGoing.bind(null, e.id, c.id)} className="flex-1">
                    <button className={`h-12 w-full rounded-xl text-base font-semibold ${going ? "bg-emerald-600 text-white" : "bg-amber-500 text-white"}`}>
                      {multi ? `${c.firstName}: ` : ""}{going ? "✓ Gidiyor" : "Gideceğim"}
                    </button>
                  </form>
                );
              })}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
