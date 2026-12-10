import Link from "next/link";
import { coachColor } from "@/lib/coach-color";

const TZ = "Europe/Istanbul";
const ROW = 30; // px / 30 dk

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

export function WeekCalendar({ days, slots, todayYmd, nowMin, href, selected, showCoach }: {
  days: { ymd: string; label: string }[];
  slots: CalSlot[];
  todayYmd: string;
  nowMin: number;
  href: (slotId: string) => string;
  selected?: string;
  showCoach: boolean;
}) {
  const mins = slots.flatMap((s) => [trMinutes(s.startsAt), trMinutes(s.startsAt) + s.durationMin]);
  const from = Math.min(8 * 60, ...mins.map((m) => Math.floor(m / 60) * 60));
  const to = Math.max(22 * 60, ...mins.map((m) => Math.ceil(m / 60) * 60));
  const rows = (to - from) / 30;
  const height = rows * ROW;
  const byDay = new Map<string, CalSlot[]>();
  for (const s of slots) byDay.set(trDay(s.startsAt), [...(byDay.get(trDay(s.startsAt)) ?? []), s]);

  return (
    <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-slate-200">
      <div style={{ minWidth: days.length > 1 ? 820 : 320 }}>
        <div className="sticky top-0 z-10 flex border-b border-slate-200 bg-white">
          <div className="w-14 shrink-0" />
          {days.map((d) => (
            <div key={d.ymd} className={`flex-1 border-l border-slate-100 py-2 text-center text-sm font-semibold ${d.ymd === todayYmd ? "text-violet-700" : "text-slate-600"}`}>
              <span className={d.ymd === todayYmd ? "rounded-full bg-violet-600 px-2.5 py-1 text-white" : ""}>{d.label}</span>
            </div>
          ))}
        </div>
        <div className="relative my-3 flex" style={{ height }}>
          <div className="relative w-14 shrink-0">
            {Array.from({ length: rows / 2 + 1 }, (_, i) => (
              <span key={i} className="absolute right-2 -translate-y-1/2 text-xs text-slate-400" style={{ top: i * 2 * ROW }}>{hhmm(from + i * 60)}</span>
            ))}
          </div>
          {days.map((d) => (
            <div key={d.ymd} className={`relative flex-1 border-l border-slate-100 ${d.ymd === todayYmd ? "bg-violet-50/40" : ""}`}>
              {Array.from({ length: rows }, (_, i) => (
                <div key={i} className={`absolute inset-x-0 border-t ${i % 2 ? "border-dashed border-slate-100" : "border-slate-200"}`} style={{ top: i * ROW }} />
              ))}
              {d.ymd === todayYmd && nowMin >= from && nowMin <= to && (
                <div className="absolute inset-x-0 z-[5] border-t-2 border-red-500" style={{ top: ((nowMin - from) / 30) * ROW }} />
              )}
              {layout(byDay.get(d.ymd) ?? []).map(({ s, start, lane, lanes }) => {
                const color = coachColor(s.coach);
                const name = s.member ? `${s.member.firstName} ${s.member.lastName}` : "Boş";
                const style: React.CSSProperties = {
                  top: ((start - from) / 30) * ROW + 1,
                  height: (s.durationMin / 30) * ROW - 2,
                  left: `calc(${(lane / lanes) * 100}% + 2px)`,
                  width: `calc(${100 / lanes}% - 4px)`,
                  borderLeft: `4px solid ${color}`,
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
                    className={`absolute z-[6] overflow-hidden rounded-md px-1.5 py-0.5 text-[11px] leading-tight shadow-sm hover:z-20 hover:shadow-md ${selected === s.id ? "ring-2 ring-slate-900" : ""}`}
                    title={`${hhmm(start)} · ${s.coach.name} · ${name}`}>
                    <b>{hhmm(start)}</b> {s.status === "REQUESTED" ? "⏳ " : ""}{name}
                    {s.completedAt && <span className="block truncate font-semibold">✓ Ders yapıldı</span>}
                    {showCoach && <span className="block truncate opacity-80">{s.coach.name}</span>}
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
