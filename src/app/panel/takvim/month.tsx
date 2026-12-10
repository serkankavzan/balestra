import Link from "next/link";
import { db } from "@/lib/db";
import { CAL_COLORS, SERIES, dayKey, groupShade, fmtDay, fmtTime, kindOf, parseSchedule, seriesOf } from "@/lib/events";
import { addDays, isoDay, todayTR } from "@/lib/profile";
import { cityColor } from "@/lib/branch-color";
import { coachColor } from "@/lib/coach-color";

type Lesson = { time: string; name: string; pending: boolean; done: boolean };
type Item = {
  key: string; time: string; title: string; sub: string; color: string; style?: React.CSSProperties; layer: string; going?: number; href?: string;
  /** Yönetici görünümü: bir hocanın o günkü dersleri tek kutuda */
  coach?: { name: string; hex: string; lessons: Lesson[] };
};

const LAYERS = [
  ...SERIES.map((s) => ({ key: s.key as string, label: s.label, color: s.color as string })),
  { key: "MUSABAKA", label: "Diğer Müsabaka", color: CAL_COLORS.MUSABAKA },
  { key: "ANTRENMAN", label: "Ders Programı", color: "bg-gradient-to-r from-blue-950 to-blue-400" },
  { key: "OZEL_DERS", label: "Özel Dersler", color: CAL_COLORS.OZEL_DERS },
  { key: "KULUP", label: "Kulüp", color: CAL_COLORS.KULUP },
];
const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const WEEK = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
const ymd = (d: Date) => d.toISOString().slice(0, 10);

/** Google Takvim tarzı ay görünümü. Katmanlar açılıp kapanır; antrenör yalnızca kendi şubesini/kendi özel derslerini görür. */
export async function MonthCalendar({ clubId, sp, branchId, coachId, isStaff }: {
  clubId: string;
  sp: Record<string, string | string[] | undefined>;
  branchId: string | null;
  coachId: string | null;
  isStaff: boolean;
}) {
  const s = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const today = todayTR();
  const todayKey = ymd(today);
  const ay = /^\d{4}-\d{2}$/.test(s("ay")) ? s("ay") : todayKey.slice(0, 7);
  const monthStart = new Date(`${ay}-01T00:00:00Z`);
  const monthEnd = new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 1));
  const gridStart = addDays(monthStart, -(isoDay(monthStart) - 1));
  const gridDays = Math.ceil((monthEnd.getTime() - gridStart.getTime()) / 86_400_000 / 7) * 7;
  const gridEnd = addDays(gridStart, gridDays);
  const sel = /^\d{4}-\d{2}-\d{2}$/.test(s("gun")) ? s("gun") : todayKey.startsWith(ay) ? todayKey : `${ay}-01`;
  const hidden = new Set(s("gizle") ? s("gizle").split(",") : isStaff && !branchId && !s("sube") ? ["ANTRENMAN"] : []);
  const subeFilter = isStaff ? s("sube") : "";
  const effBranch = branchId ?? (subeFilter || null);

  const qs = (over: Record<string, string | string[] | undefined>) => {
    const p = new URLSearchParams();
    const val = { ay, gun: sel, gizle: [...hidden], sube: subeFilter, ...over };
    if (val.ay) p.set("ay", val.ay as string);
    if (val.gun && !over.ay) p.set("gun", val.gun as string);
    const g = val.gizle as string[];
    p.set("gizle", g.join(",") || "-");
    if (val.sube) p.set("sube", val.sube as string);
    return `/panel/takvim?${p.toString()}`;
  };
  const toggle = (k: string) => (hidden.has(k) ? [...hidden].filter((x) => x !== k && x !== "-") : [...hidden, k].filter((x) => x !== "-"));
  const shift = (n: number) => ymd(new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + n, 1))).slice(0, 7);

  const memberScope = { status: "ACTIVE" as const, ...(effBranch ? { branchId: effBranch } : {}) };
  const [branches, competitions, clubEvents, groups, slots] = await Promise.all([
    db.branch.findMany({ where: { clubId }, orderBy: { name: "asc" } }),
    db.event.findMany({
      where: { clubId, kind: "MUSABAKA", startsAt: { lt: gridEnd }, OR: [{ startsAt: { gte: addDays(gridStart, -1) } }, { endDate: { gte: gridStart } }] },
      include: { _count: { select: { registrations: { where: { member: memberScope } } } } },
      orderBy: { startsAt: "asc" },
    }),
    db.event.findMany({
      where: { clubId, kind: { not: "MUSABAKA" }, memberId: null, startsAt: { gte: addDays(gridStart, -1), lt: gridEnd }, ...(effBranch ? { OR: [{ branchId: null }, { branchId: effBranch }] } : {}) },
      orderBy: { startsAt: "asc" },
    }),
    db.trainingGroup.findMany({ where: { clubId, ...(effBranch ? { branchId: effBranch } : {}) }, include: { branch: true }, orderBy: { name: "asc" } }),
    db.coachSlot.findMany({
      where: { status: { not: "OPEN" }, startsAt: { gte: addDays(gridStart, -1), lt: gridEnd }, coach: { clubId }, ...(coachId ? { coachId } : effBranch ? { coach: { clubId, branchId: effBranch } } : {}) },
      include: { coach: true, member: true },
      orderBy: { startsAt: "asc" },
    }),
  ]);

  const days = new Map<string, Item[]>();
  const push = (k: string, it: Item) => { if (!hidden.has(it.layer)) days.set(k, [...(days.get(k) ?? []), it]); };
  for (let i = 0; i < gridDays; i++) {
    const d = addDays(gridStart, i);
    const k = ymd(d);
    for (const g of groups) {
      for (const x of parseSchedule(g.schedule).filter((x) => x.day === isoDay(d))) {
        push(k, { key: `g-${g.id}-${k}-${x.start}`, time: `${x.start}${x.end ? `–${x.end}` : ""}`, title: g.name, sub: g.branch.name, color: groupShade(g.name), layer: "ANTRENMAN" });
      }
    }
    for (const e of competitions) {
      const start = dayKey(e.startsAt);
      const end = e.endDate ? ymd(e.endDate) : start;
      if (k < start || k > end) continue;
      const sr = seriesOf(e.series);
      push(k, {
        key: `m-${e.id}-${k}`, time: k === start ? fmtTime(e.startsAt) : "", title: e.title,
        sub: [sr?.label ?? "Müsabaka", e.ageGroup, e.location].filter(Boolean).join(" · "),
        color: sr?.color ?? CAL_COLORS.MUSABAKA, layer: sr?.key ?? "MUSABAKA", going: e._count.registrations,
        href: e._count.registrations ? `/panel/musabakalar?m=${e.id}` : undefined,
      });
    }
  }
  // Yönetici (tüm hocalar): özel dersler hoca hoca gruplanır, her hoca kendi renginde (Serkan 2026-12-10)
  const groupByCoach = isStaff && !coachId;
  const byCoachDay = new Map<string, { day: string; coach: (typeof slots)[number]["coach"]; list: typeof slots }>();
  for (const sl of groupByCoach ? slots : []) {
    const k = `${dayKey(sl.startsAt)}|${sl.coachId}`;
    const g = byCoachDay.get(k) ?? { day: dayKey(sl.startsAt), coach: sl.coach, list: [] };
    g.list.push(sl);
    byCoachDay.set(k, g);
  }
  for (const g of byCoachDay.values()) {
    const hex = coachColor(g.coach);
    push(g.day, {
      key: `c-${g.coach.id}-${g.day}`, time: fmtTime(g.list[0].startsAt), title: `${g.coach.name.split(" ")[0]} · ${g.list.length}`,
      sub: `${g.list.length} özel ders`, color: "", style: { background: hex }, layer: "OZEL_DERS",
      href: `/panel/ozel-ders?gorunum=gun&hafta=${g.day}&hoca=${g.coach.id}`,
      coach: {
        name: g.coach.name, hex,
        lessons: g.list.map((sl) => ({ time: fmtTime(sl.startsAt), name: sl.member ? `${sl.member.firstName} ${sl.member.lastName}` : "Özel ders", pending: sl.status === "REQUESTED", done: !!sl.completedAt })),
      },
    });
  }
  for (const sl of groupByCoach ? [] : slots) {
    push(dayKey(sl.startsAt), {
      key: `s-${sl.id}`, time: fmtTime(sl.startsAt), title: `${sl.member ? `${sl.member.firstName} ${sl.member.lastName}` : "Özel ders"}${sl.status === "REQUESTED" ? " ⏳" : ""}`,
      sub: `Özel ders · ${sl.coach.name} · ${sl.durationMin} dk`, color: CAL_COLORS.OZEL_DERS, layer: "OZEL_DERS", href: "/panel/ozel-ders",
    });
  }
  for (const e of clubEvents) {
    push(dayKey(e.startsAt), { key: `e-${e.id}`, time: fmtTime(e.startsAt), title: e.title, sub: [kindOf(e.kind).label, e.location].filter(Boolean).join(" · "), color: CAL_COLORS.KULUP, layer: "KULUP" });
  }
  const order = (l: Item[]) => [...l].sort((a, b) => Number(b.layer !== "ANTRENMAN") - Number(a.layer !== "ANTRENMAN") || a.time.localeCompare(b.time));
  const selItems = order(days.get(sel) ?? []).sort((a, b) => a.time.localeCompare(b.time));

  return (
    <div className="space-y-4">
      {isStaff && (
        <div className="flex flex-wrap gap-2">
          <Link href={qs({ sube: "" })} scroll={false} className={`rounded-full px-4 py-2 text-sm font-semibold ${!subeFilter ? "bg-slate-900 text-white" : "bg-white ring-1 ring-slate-200"}`}>Tüm şubeler</Link>
          {branches.map((b) => (
            <Link key={b.id} href={qs({ sube: b.id })} scroll={false} className={`rounded-full px-4 py-2 text-sm font-semibold ${subeFilter === b.id ? `${cityColor(b.name).solid} text-white` : "bg-white ring-1 ring-slate-200"}`}>{b.name}</Link>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-1.5">
        {LAYERS.map((l) => {
          const off = hidden.has(l.key);
          return (
            <Link key={l.key} href={qs({ gizle: toggle(l.key) })} scroll={false}
              className={`flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold ${off ? "bg-white/10 text-white/60 line-through ring-1 ring-white/30" : `${l.color} text-white shadow-sm`}`}>
              <span className={`h-2.5 w-2.5 rounded-full ${off ? "bg-white/40" : "bg-white"}`} />{l.label}
            </Link>
          );
        })}
        <Link href={qs({ gizle: ["-"] })} scroll={false} className="rounded-full bg-white px-3 py-2 text-sm font-semibold text-slate-700">Hepsini göster</Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <section className="card overflow-hidden p-0">
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
            <Link href={qs({ ay: shift(-1) })} scroll={false} className="flex h-10 w-10 items-center justify-center rounded-full text-2xl hover:bg-slate-100" aria-label="Önceki ay">‹</Link>
            <div className="flex items-center gap-3">
              <b className="text-lg">{MONTHS[monthStart.getUTCMonth()]} {monthStart.getUTCFullYear()}</b>
              <Link href={qs({ ay: todayKey.slice(0, 7), gun: todayKey })} scroll={false} className="rounded-lg px-3 py-1 text-sm font-semibold ring-1 ring-slate-300">Bugün</Link>
            </div>
            <Link href={qs({ ay: shift(1) })} scroll={false} className="flex h-10 w-10 items-center justify-center rounded-full text-2xl hover:bg-slate-100" aria-label="Sonraki ay">›</Link>
          </div>
          <div className="grid grid-cols-7 border-b border-slate-100 text-center text-xs font-semibold text-slate-500">
            {WEEK.map((w) => <div key={w} className="py-1.5">{w}</div>)}
          </div>
          <div className="grid grid-cols-7">
            {Array.from({ length: gridDays }, (_, i) => {
              const d = addDays(gridStart, i);
              const k = ymd(d);
              const items = order(days.get(k) ?? []);
              const inMonth = k.startsWith(ay);
              return (
                <Link key={k} href={qs({ gun: k })} scroll={false}
                  className={`min-h-28 border-b border-r border-slate-100 p-1 text-left ${inMonth ? "bg-white" : "bg-slate-50"} ${k === sel ? "ring-2 ring-inset ring-sky-500" : ""}`}>
                  <span className={`mb-0.5 flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${k === todayKey ? "bg-sky-600 text-white" : inMonth ? "text-slate-800" : "text-slate-400"}`}>{d.getUTCDate()}</span>
                  <span className="block space-y-0.5">
                    {items.slice(0, 4).map((it) => (
                      <span key={it.key} style={it.style} className={`block truncate rounded px-1 text-[11px] font-medium leading-4 text-white ${it.color}`}>
                        {it.going ? `★${it.going} ` : ""}{it.coach ? `🤺 ${it.title}` : it.layer === "ANTRENMAN" || it.layer === "OZEL_DERS" ? `${it.time.slice(0, 5)} ${it.title}` : it.title}
                      </span>
                    ))}
                    {items.length > 4 && <span className="block text-center text-[11px] font-semibold text-slate-500">+{items.length - 4}</span>}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-white">{fmtDay(new Date(sel + "T12:00:00Z"))}</h2>
          {selItems.length === 0 && <p className="card text-sm text-slate-500">Bu gün için takvimde bir şey yok.</p>}
          {selItems.map((it) => {
            if (it.coach) {
              return (
                <Link key={it.key} href={it.href!} className="block overflow-hidden rounded-2xl bg-white shadow-sm hover:ring-2 hover:ring-sky-300">
                  <div className="flex items-center gap-2 px-3 py-2 text-white" style={{ background: it.coach.hex }}>
                    <span className="text-base">🤺</span>
                    <b className="flex-1 text-sm">{it.coach.name}</b>
                    <span className="rounded-full bg-white/25 px-2 py-0.5 text-xs font-semibold">{it.coach.lessons.length} ders</span>
                  </div>
                  <ul className="divide-y divide-slate-100">
                    {it.coach.lessons.map((l, i) => (
                      <li key={i} className="flex items-center gap-2 px-3 py-1.5 text-sm">
                        <span className="w-11 shrink-0 font-semibold tabular-nums" style={{ color: it.coach!.hex }}>{l.time}</span>
                        <span className="flex-1 truncate">{l.name}</span>
                        {l.pending && <span className="text-xs text-amber-600">⏳ onay</span>}
                        {l.done && <span className="text-xs font-semibold text-emerald-700">✓ yapıldı</span>}
                      </li>
                    ))}
                  </ul>
                </Link>
              );
            }
            const body = (
              <>
                <span style={it.style} className={`h-12 w-1.5 shrink-0 rounded-full ${it.color}`} />
                <span className="min-w-0 flex-1">
                  <b className="block">{it.title}</b>
                  <span className="block text-xs text-slate-500">{it.sub}</span>
                  {it.going ? <span className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">★ {it.going} sporcu katılıyor ›</span> : null}
                </span>
                {it.time && <span className="shrink-0 text-sm font-semibold text-slate-700">{it.time}</span>}
              </>
            );
            return it.href ? (
              <Link key={it.key} href={it.href} className="card flex items-center gap-3 !p-3 hover:ring-2 hover:ring-sky-300">{body}</Link>
            ) : (
              <div key={it.key} className="card flex items-center gap-3 !p-3">{body}</div>
            );
          })}
        </section>
      </div>
    </div>
  );
}
