import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { CAL_COLORS, SERIES, dayKey, groupShade, fmtDay, fmtTime, kindOf, parseSchedule, seriesOf } from "@/lib/events";
import { addDays, isoDay, todayTR } from "@/lib/profile";
import { toggleGoing } from "../actions";

export const metadata: Metadata = { title: "Takvim" };

type Item = {
  key: string;
  time: string;
  title: string;
  sub: string;
  color: string;
  layer: string;
  eventId?: string;
  going?: boolean;
};

/** Takvimde açılıp kapatılabilen katmanlar (Google Takvim'deki takvim listesi gibi) */
const LAYERS = [
  { key: "ANTRENMAN", label: "Antrenman", color: "bg-gradient-to-r from-blue-950 to-blue-400" },
  { key: "OZEL_DERS", label: "Özel Ders", color: CAL_COLORS.OZEL_DERS },
  ...SERIES.map((s) => ({ key: s.key, label: s.label, color: s.color })),
  { key: "MUSABAKA", label: "Diğer Müsabaka", color: CAL_COLORS.MUSABAKA },
  { key: "KULUP", label: "Kulüp", color: CAL_COLORS.KULUP },
] as const;

const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const WEEK = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
const ymd = (d: Date) => d.toISOString().slice(0, 10);

export default async function ParentCalendar({ searchParams }: PageProps<"/veli/takvim">) {
  const user = await requireUser(["PARENT"]);
  const sp = await searchParams;
  const today = todayTR();
  const todayKey = ymd(today);

  const ay = typeof sp.ay === "string" && /^\d{4}-\d{2}$/.test(sp.ay) ? sp.ay : todayKey.slice(0, 7);
  const monthStart = new Date(`${ay}-01T00:00:00Z`);
  const monthEnd = new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 1));
  const gridStart = addDays(monthStart, -(isoDay(monthStart) - 1));
  const gridDays = Math.ceil((monthEnd.getTime() - gridStart.getTime()) / 86_400_000 / 7) * 7;
  const gridEnd = addDays(gridStart, gridDays);
  const sel = typeof sp.gun === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.gun) ? sp.gun : todayKey.startsWith(ay) ? todayKey : `${ay}-01`;

  const hidden = new Set(typeof sp.gizle === "string" ? sp.gizle.split(",").filter(Boolean) : []);
  const qs = (over: { ay?: string; gun?: string; gizle?: string[] }) => {
    const p = new URLSearchParams();
    p.set("ay", over.ay ?? ay);
    if (over.gun ?? (over.ay ? null : sel)) p.set("gun", (over.gun ?? sel)!);
    const g = over.gizle ?? [...hidden];
    if (g.length) p.set("gizle", g.join(","));
    return `/veli/takvim?${p.toString()}`;
  };
  const toggleLayer = (k: string) => (hidden.has(k) ? [...hidden].filter((x) => x !== k) : [...hidden, k]);
  const shiftMonth = (n: number) => {
    const d = new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + n, 1));
    return ymd(d).slice(0, 7);
  };

  const children = await db.member.findMany({
    where: { status: "ACTIVE", guardians: { some: { userId: user.id } } },
    include: {
      group: true,
      registrations: { select: { eventId: true } },
      coachSlots: { where: { startsAt: { gte: addDays(gridStart, -1), lt: addDays(gridEnd, 1) } }, include: { coach: true } },
    },
    orderBy: { firstName: "asc" },
  });
  const childIds = children.map((c) => c.id);
  const branchIds = [...new Set(children.map((c) => c.branchId))];
  const multi = children.length > 1;

  const [competitions, clubEvents, upcoming] = await Promise.all([
    db.event.findMany({
      where: {
        clubId: user.clubId,
        kind: "MUSABAKA",
        startsAt: { lt: gridEnd },
        OR: [{ startsAt: { gte: addDays(gridStart, -1) } }, { endDate: { gte: gridStart } }],
      },
      orderBy: { startsAt: "asc" },
    }),
    db.event.findMany({
      where: {
        clubId: user.clubId,
        kind: { not: "MUSABAKA" },
        startsAt: { gte: addDays(gridStart, -1), lt: gridEnd },
        OR: [{ memberId: null, branchId: null }, { memberId: null, branchId: { in: branchIds } }, { memberId: { in: childIds } }],
      },
      orderBy: { startsAt: "asc" },
    }),
    db.event.findMany({
      where: { clubId: user.clubId, kind: "MUSABAKA", registrations: { some: { memberId: { in: childIds } } }, OR: [{ startsAt: { gte: today } }, { endDate: { gte: today } }] },
      orderBy: { startsAt: "asc" },
    }),
  ]);

  const goingIds = new Map<string, string[]>();
  for (const c of children) for (const r of c.registrations) goingIds.set(r.eventId, [...(goingIds.get(r.eventId) ?? []), c.id]);

  // Gün gün takvim öğeleri
  const days = new Map<string, Item[]>();
  const push = (k: string, it: Item) => {
    if (hidden.has(it.layer)) return;
    days.set(k, [...(days.get(k) ?? []), it]);
  };

  for (let i = 0; i < gridDays; i++) {
    const d = addDays(gridStart, i);
    const k = ymd(d);
    // Grubun haftalık ders programı (yoksa sporcunun antrenman günleri)
    for (const c of children) {
      const sched = parseSchedule(c.group?.schedule ?? []);
      const lessons = sched.length ? sched.filter((s) => s.day === isoDay(d)) : c.trainingDays.includes(isoDay(d)) ? [{ day: isoDay(d), start: "", end: "" }] : [];
      for (const s of lessons) {
        push(k, {
          key: `t-${c.id}-${k}-${s.start}`,
          time: s.start ? `${s.start}${s.end ? `–${s.end}` : ""}` : "",
          title: multi ? `Antrenman · ${c.firstName}` : "Antrenman",
          sub: c.group?.name ?? "",
          color: groupShade(c.group?.name),
          layer: "ANTRENMAN",
        });
      }
    }
    // Müsabakalar (çok günlüler her güne yayılır)
    for (const e of competitions) {
      const start = dayKey(e.startsAt);
      const end = e.endDate ? ymd(e.endDate) : start;
      if (k < start || k > end) continue;
      const s = seriesOf(e.series);
      const going = goingIds.has(e.id);
      push(k, {
        key: `m-${e.id}-${k}`,
        time: k === start ? fmtTime(e.startsAt) : "",
        title: e.title,
        sub: [s?.label ?? "Müsabaka", e.ageGroup, e.location].filter(Boolean).join(" · "),
        color: s?.color ?? CAL_COLORS.MUSABAKA,
        layer: s?.key ?? "MUSABAKA",
        eventId: e.id,
        going,
      });
    }
  }
  for (const c of children) {
    for (const s of c.coachSlots) {
      push(dayKey(s.startsAt), {
        key: `s-${s.id}`,
        time: fmtTime(s.startsAt),
        title: (multi ? `Özel Ders · ${c.firstName}` : "Özel Ders") + (s.status === "REQUESTED" ? " (onay bekliyor)" : ""),
        sub: [s.coach.name, `${s.durationMin} dk`].join(" · "),
        color: CAL_COLORS.OZEL_DERS,
        layer: "OZEL_DERS",
      });
    }
  }
  for (const e of clubEvents) {
    const k = kindOf(e.kind);
    const lesson = e.kind === "OZEL_DERS";
    push(dayKey(e.startsAt), {
      key: `e-${e.id}`,
      time: fmtTime(e.startsAt),
      title: e.title,
      sub: [k.label, e.location].filter(Boolean).join(" · "),
      color: lesson ? CAL_COLORS.OZEL_DERS : e.kind === "ANTRENMAN" ? CAL_COLORS.ANTRENMAN : CAL_COLORS.KULUP,
      layer: lesson ? "OZEL_DERS" : e.kind === "ANTRENMAN" ? "ANTRENMAN" : "KULUP",
    });
  }
  const sortItems = (list: Item[]) =>
    [...list].sort((a, b) => Number(b.layer !== "ANTRENMAN" && !!b.eventId) - Number(a.layer !== "ANTRENMAN" && !!a.eventId) || a.time.localeCompare(b.time));
  const selItems = sortItems(days.get(sel) ?? []);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold">Takvim</h1>
        <Link href={qs({ ay: todayKey.slice(0, 7), gun: todayKey })} className="rounded-xl bg-white/15 px-3 py-2 text-sm font-semibold text-white ring-1 ring-white/30">Bugün</Link>
      </div>

      {/* Katmanlar: dokununca açılır/kapanır */}
      <div className="flex flex-wrap gap-1.5">
        {LAYERS.map((l) => {
          const off = hidden.has(l.key);
          return (
            <Link key={l.key} href={qs({ gizle: toggleLayer(l.key) })} scroll={false}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${off ? "bg-white/10 text-white/60 line-through ring-1 ring-white/20" : `${l.color} text-white shadow-sm`}`}>
              <span className={`h-2 w-2 rounded-full ${off ? "bg-white/40" : "bg-white"}`} />{l.label}
            </Link>
          );
        })}
      </div>

      {/* Ay görünümü */}
      <section className="card overflow-hidden p-0">
        <div className="flex items-center justify-between border-b border-slate-100 px-2 py-2">
          <Link href={qs({ ay: shiftMonth(-1) })} scroll={false} className="flex h-10 w-10 items-center justify-center rounded-full text-2xl text-slate-600 hover:bg-slate-100" aria-label="Önceki ay">‹</Link>
          <b className="text-lg text-slate-900">{MONTHS[monthStart.getUTCMonth()]} {monthStart.getUTCFullYear()}</b>
          <Link href={qs({ ay: shiftMonth(1) })} scroll={false} className="flex h-10 w-10 items-center justify-center rounded-full text-2xl text-slate-600 hover:bg-slate-100" aria-label="Sonraki ay">›</Link>
        </div>
        <div className="grid grid-cols-7 border-b border-slate-100 text-center text-[11px] font-semibold text-slate-500">
          {WEEK.map((w) => <div key={w} className="py-1">{w}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {Array.from({ length: gridDays }, (_, i) => {
            const d = addDays(gridStart, i);
            const k = ymd(d);
            const items = sortItems(days.get(k) ?? []);
            const inMonth = k.startsWith(ay);
            const isToday = k === todayKey;
            const isSel = k === sel;
            return (
              <Link key={k} href={qs({ gun: k })} scroll={false}
                className={`min-h-20 border-b border-r border-slate-100 p-0.5 text-left ${inMonth ? "bg-white" : "bg-slate-50"} ${isSel ? "ring-2 ring-inset ring-sky-500" : ""}`}>
                <span className={`mx-auto mb-0.5 flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${isToday ? "bg-sky-600 text-white" : inMonth ? "text-slate-800" : "text-slate-400"}`}>
                  {d.getUTCDate()}
                </span>
                <span className="block space-y-0.5">
                  {items.slice(0, 3).map((it) => (
                    <span key={it.key} className={`block truncate rounded px-1 text-[10px] font-medium leading-4 text-white ${it.going ? "bg-emerald-600 ring-2 ring-yellow-300" : it.color}`}>
                      {it.going ? "★ " : ""}{it.layer === "ANTRENMAN" ? (it.time ? it.time.slice(0, 5) : "Antrenman") : it.title}
                    </span>
                  ))}
                  {items.length > 3 && <span className="block text-center text-[10px] font-semibold text-slate-500">+{items.length - 3}</span>}
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Seçilen gün */}
      <section className="space-y-2">
        <h2 className="text-lg font-semibold capitalize">{fmtDay(new Date(sel + "T12:00:00Z"))}</h2>
        {selItems.length === 0 && <p className="card text-sm text-slate-500">Bu gün için takvimde bir şey yok.</p>}
        {selItems.map((it) => (
          <div key={it.key} className={`flex items-center gap-3 rounded-2xl p-3 shadow-sm ${it.going ? "bg-emerald-600 text-white ring-2 ring-yellow-300" : "bg-white ring-1 ring-slate-200"}`}>
            <span className={`h-12 w-1.5 shrink-0 rounded-full ${it.going ? "bg-yellow-300" : it.color}`} />
            <div className="min-w-0 flex-1">
              <p className={`font-semibold ${it.going ? "text-white" : "text-slate-900"}`}>{it.going && "★ "}{it.title}</p>
              {it.sub && <p className={`text-xs ${it.going ? "text-white/85" : "text-slate-500"}`}>{it.sub}</p>}
              {it.eventId && children.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {children.map((c) => {
                    const going = goingIds.get(it.eventId!)?.includes(c.id);
                    return (
                      <form key={c.id} action={toggleGoing.bind(null, it.eventId!, c.id)}>
                        <button className={`h-10 rounded-xl px-4 text-sm font-semibold ${going ? "bg-white text-emerald-700" : "bg-orange-500 text-white"}`}>
                          {multi ? `${c.firstName}: ` : ""}{going ? "✓ Katılıyor" : "Katılıyorum"}
                        </button>
                      </form>
                    );
                  })}
                </div>
              )}
            </div>
            {it.time && <span className={`shrink-0 text-sm font-semibold ${it.going ? "text-white" : "text-slate-700"}`}>{it.time}</span>}
          </div>
        ))}
      </section>

      {upcoming.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">🏆 Gideceğim Müsabakalar</h2>
          {upcoming.map((e) => {
            const s = seriesOf(e.series);
            const start = dayKey(e.startsAt);
            return (
              <Link key={e.id} href={qs({ ay: start.slice(0, 7), gun: start })} className="flex items-center gap-3 rounded-2xl bg-emerald-600 p-3 text-white shadow-sm ring-2 ring-yellow-300">
                <span className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl text-white ${s?.color ?? CAL_COLORS.MUSABAKA}`}>
                  <b className="text-lg leading-none">{Number(start.slice(8))}</b>
                  <span className="text-[10px] uppercase">{MONTHS[Number(start.slice(5, 7)) - 1].slice(0, 3)}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <b className="block text-white">{e.title}</b>
                  <span className="text-xs text-white/85">
                    {[s?.label, e.ageGroup, e.location].filter(Boolean).join(" · ")}
                    {multi && ` · ${children.filter((c) => goingIds.get(e.id)?.includes(c.id)).map((c) => c.firstName).join(", ")}`}
                  </span>
                </span>
              </Link>
            );
          })}
        </section>
      )}
    </div>
  );
}
