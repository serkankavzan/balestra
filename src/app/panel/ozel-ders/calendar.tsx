import Link from "next/link";
import { coachColor } from "@/lib/coach-color";

const TZ = "Europe/Istanbul";

export type CalSlot = {
  id: string;
  startsAt: Date;
  durationMin: number;
  status: string;
  completedAt?: Date | null;
  coach: { id: string; name: string; color: string | null };
  member: { firstName: string; lastName: string } | null;
};

/** Türkiye saatine göre gece yarısından beri dakika. */
export function trMinutes(d: Date) {
  const [h, m] = d.toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).split(":").map(Number);
  return (h % 24) * 60 + m;
}
const trDay = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: TZ });
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** Çakışan dersleri yan yana şeritlere böler (Google Takvim gibi). */
function layout(list: CalSlot[]) {
  const items = list
    .map((s) => ({ s, start: trMinutes(s.startsAt), end: trMinutes(s.startsAt) + s.durationMin, lane: 0, lanes: 1 }))
    .sort((a, b) => a.start - b.start || a.s.coach.name.localeCompare(b.s.coach.name, "tr"));
  let cluster: typeof items = [];
  let clusterEnd = -1;
  const flush = () => {
    const n = Math.max(1, ...cluster.map((c) => c.lane + 1));
    for (const c of cluster) c.lanes = n;
    cluster = [];
  };
  for (const it of items) {
    if (it.start >= clusterEnd) { flush(); clusterEnd = -1; }
    const used = new Set(cluster.filter((c) => c.end > it.start).map((c) => c.lane));
    let lane = 0;
    while (used.has(lane)) lane++;
    it.lane = lane;
    cluster.push(it);
    clusterEnd = Math.max(clusterEnd, it.end);
  }
  flush();
  return items;
}

export function WeekCalendar({ days, slots, todayYmd, nowMin, href, selected, showCoach, rowPx = 40 }: {
  days: { ymd: string; wd: string; num: number }[];
  slots: CalSlot[];
  todayYmd: string;
  nowMin: number;
  href: (slotId: string) => string;
  selected?: string;
  showCoach: boolean;
  /** 30 dakikanın yüksekliği (px) */
  rowPx?: number;
}) {
  const ROW = rowPx;
  const narrow = days.length > 3;
  const mins = slots.flatMap((s) => [trMinutes(s.startsAt), trMinutes(s.startsAt) + s.durationMin]);
  const from = Math.min(8 * 60, ...mins.map((m) => Math.floor(m / 60) * 60));
  const to = Math.max(22 * 60, ...mins.map((m) => Math.ceil(m / 60) * 60));
  const rows = (to - from) / 30;
  const height = rows * ROW;
  const byDay = new Map<string, CalSlot[]>();
  for (const s of slots) byDay.set(trDay(s.startsAt), [...(byDay.get(trDay(s.startsAt)) ?? []), s]);

  return (
    <div className="bg-white">
      <div>
        <div className="sticky top-[60px] z-[9] flex border-b border-slate-200 bg-white">
          <div className="w-11 shrink-0 sm:w-14" />
          {days.map((d) => {
            const isToday = d.ymd === todayYmd;
            return (
              <div key={d.ymd} className="flex min-w-0 flex-1 flex-col items-center gap-0.5 border-l border-slate-100 py-1.5">
                <span className={`text-[11px] font-semibold uppercase ${isToday ? "text-violet-700" : "text-slate-500"}`}>{d.wd}</span>
                <span className={`flex items-center justify-center rounded-full font-semibold ${narrow ? "h-8 w-8 text-base" : "h-10 w-10 text-xl"} ${isToday ? "bg-violet-600 text-white" : "text-slate-800"}`}>{d.num}</span>
              </div>
            );
          })}
        </div>
        <div className="relative my-3 flex" style={{ height }}>
          <div className="relative w-11 shrink-0 sm:w-14">
            {Array.from({ length: rows / 2 + 1 }, (_, i) => (
              <span key={i} className="absolute right-1.5 -translate-y-1/2 text-[11px] text-slate-400 sm:right-2" style={{ top: i * 2 * ROW }}>{hhmm(from + i * 60)}</span>
            ))}
          </div>
          {days.map((d) => (
            <div key={d.ymd} className="relative min-w-0 flex-1 border-l border-slate-100">
              {Array.from({ length: rows }, (_, i) => (
                <div key={i} className={`absolute inset-x-0 border-t ${i % 2 ? "border-slate-50" : "border-slate-200"}`} style={{ top: i * ROW }} />
              ))}
              {d.ymd === todayYmd && nowMin >= from && nowMin <= to && (
                <div className="absolute inset-x-0 z-[7] border-t-2 border-red-500" style={{ top: ((nowMin - from) / 30) * ROW }}>
                  <span className="absolute -left-1.5 -top-[7px] h-3 w-3 rounded-full bg-red-500" />
                </div>
              )}
              {layout(byDay.get(d.ymd) ?? []).map(({ s, start, lane, lanes }) => {
                const color = coachColor(s.coach);
                const name = s.member ? `${s.member.firstName} ${s.member.lastName}` : "Boş";
                const style: React.CSSProperties = {
                  top: ((start - from) / 30) * ROW + 1,
                  height: (s.durationMin / 30) * ROW - 2,
                  left: `calc(${(lane / lanes) * 100}% + 1px)`,
                  width: `calc(${100 / lanes}% - 3px)`,
                  borderLeft: narrow ? undefined : `4px solid ${color}`,
                  ...(s.status === "CONFIRMED" && s.completedAt
                    ? { background: "#047857", color: "white", outline: "2px solid #34d399" }
                    : s.status === "CONFIRMED"
                    ? { background: color, color: "white" }
                    : s.status === "REQUESTED"
                      ? { background: "repeating-linear-gradient(45deg,#fef3c7,#fef3c7 6px,#fde68a 6px,#fde68a 12px)", color: "#78350f" }
                      : { background: "white", color, outline: `1px dashed ${color}` }),
                };
                return (
                  <Link key={s.id} href={href(s.id)} scroll={false} style={style}
                    className={`absolute z-[6] overflow-hidden rounded-md leading-tight shadow-sm hover:z-20 hover:shadow-md ${narrow ? "px-0.5 py-0.5 text-[10px]" : "px-1.5 py-1 text-xs"} ${selected === s.id ? "ring-2 ring-slate-900" : ""}`}
                    title={`${hhmm(start)} · ${s.coach.name} · ${name}`}>
                    <span className="block truncate font-semibold">{s.status === "REQUESTED" ? "⏳ " : s.completedAt ? "✓ " : ""}{narrow && s.member ? s.member.firstName : name}</span>
                    <span className="block truncate opacity-90">{hhmm(start)}{!narrow && `–${hhmm(start + s.durationMin)}`}</span>
                    {!narrow && s.completedAt && <span className="block truncate font-semibold">Ders yapıldı</span>}
                    {showCoach && <span className="block truncate opacity-80">{narrow ? s.coach.name.split(" ")[0] : s.coach.name}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Aylık görünüm (Google Takvim "Ay"): her günde dersler küçük satırlar halinde; güne dokununca Gün görünümü açılır. */
export function MonthCalendar({ days, month, slots, todayYmd, href, dayHref, selected, showCoach }: {
  days: { ymd: string; num: number }[];
  /** Gösterilen ayın 0–11 numarası; diğer aylara taşan günler soluk */
  month: number;
  slots: CalSlot[];
  todayYmd: string;
  href: (slotId: string) => string;
  dayHref: (ymd: string) => string;
  selected?: string;
  showCoach: boolean;
}) {
  const byDay = new Map<string, CalSlot[]>();
  for (const s of slots) byDay.set(trDay(s.startsAt), [...(byDay.get(trDay(s.startsAt)) ?? []), s]);
  const WD = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
  return (
    <div>
      <div className="grid grid-cols-7 border-b border-slate-200 text-center text-xs font-semibold uppercase text-slate-500">
        {WD.map((w) => <div key={w} className="py-2">{w}</div>)}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d) => {
          const list = (byDay.get(d.ymd) ?? []).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
          const lessons = list.filter((s) => s.status !== "OPEN");
          const free = list.length - lessons.length;
          const inMonth = Number(d.ymd.slice(5, 7)) - 1 === month;
          const isToday = d.ymd === todayYmd;
          const MAX = 4;
          return (
            <div key={d.ymd} className={`min-h-24 border-b border-r border-slate-100 p-1 sm:min-h-28 ${inMonth ? "" : "bg-slate-50/70"}`}>
              <Link href={dayHref(d.ymd)} className={`mx-auto mb-1 flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold ${isToday ? "bg-violet-600 text-white" : inMonth ? "text-slate-800 hover:bg-slate-100" : "text-slate-400"}`}>
                {d.num}
              </Link>
              <div className="space-y-0.5">
                {lessons.slice(0, MAX).map((s) => {
                  const col = coachColor(s.coach);
                  const done = !!s.completedAt;
                  const req = s.status === "REQUESTED";
                  const who = s.member ? `${s.member.firstName} ${s.member.lastName[0] ?? ""}.` : "";
                  return (
                    <Link key={s.id} href={href(s.id)} title={`${hhmm(trMinutes(s.startsAt))} ${who} · ${s.coach.name}`}
                      className={`flex items-center gap-1 truncate rounded px-1 py-0.5 text-[11px] leading-tight ${selected === s.id ? "ring-2 ring-slate-900" : ""}`}
                      style={req ? { background: "#fef3c7", color: "#78350f", boxShadow: "inset 0 0 0 1px #fbbf24" } : { background: done ? "#047857" : col, color: "white" }}>
                      <b className="shrink-0">{hhmm(trMinutes(s.startsAt))}</b>
                      <span className="hidden truncate sm:inline">{who}{showCoach && !who ? s.coach.name : ""}</span>
                    </Link>
                  );
                })}
                {lessons.length > MAX && <Link href={dayHref(d.ymd)} className="block px-1 text-[11px] font-semibold text-slate-500">+{lessons.length - MAX} ders daha</Link>}
                {free > 0 && <Link href={dayHref(d.ymd)} className="block truncate rounded px-1 text-[11px] text-slate-500 outline-1 outline-dashed outline-slate-300">{free} boş<span className="hidden sm:inline"> saat</span></Link>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
