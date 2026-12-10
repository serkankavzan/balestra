import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { parseSchedule } from "@/lib/events";
import { DAYS, parseDateInput, todayTR } from "@/lib/profile";

export const metadata: Metadata = { title: "Ders Programı" };

const DAY_MS = 86_400_000;
const SPAN = 14; // bugünden itibaren 14 gün
const TZ = "Europe/Istanbul";
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const hm = (d: Date) => d.toLocaleTimeString("tr-TR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];

type Item = { key: string; kind: "GRUP" | "OZEL"; start: string; end: string; kid: string; title: string; sub: string; pending?: boolean; done?: boolean };

/**
 * Veli ders programı (Serkan 2026-12-10): bugünden başlayan gün şeridi, dokunulan günün grup dersleri
 * ve özel dersleri kutular halinde; altında sonraki günler.
 */
export default async function ProgramPage({ searchParams }: PageProps<"/veli/program">) {
  const user = await requireUser(["PARENT"]);
  const sp = await searchParams;
  const today = todayTR();
  const days = Array.from({ length: SPAN }, (_, i) => new Date(today.getTime() + i * DAY_MS));
  const picked = parseDateInput(typeof sp.gun === "string" ? sp.gun : "");
  const sel = days.find((d) => picked && ymd(d) === ymd(picked)) ?? today;

  const children = await db.member.findMany({
    where: { status: "ACTIVE", guardians: { some: { userId: user.id } } },
    include: { branch: true, group: true },
    orderBy: { firstName: "asc" },
  });
  const from = new Date(`${ymd(today)}T00:00:00+03:00`);
  const slots = await db.coachSlot.findMany({
    where: {
      memberId: { in: children.map((c) => c.id) },
      status: { in: ["CONFIRMED", "REQUESTED"] },
      startsAt: { gte: from, lt: new Date(from.getTime() + SPAN * DAY_MS) },
    },
    include: { coach: true },
    orderBy: { startsAt: "asc" },
  });
  const many = children.length > 1;

  function itemsFor(day: Date): Item[] {
    const n = ((day.getUTCDay() + 6) % 7) + 1;
    const list: Item[] = [];
    for (const c of children) {
      for (const x of parseSchedule(c.group?.schedule ?? []).filter((x) => x.day === n)) {
        list.push({ key: `g${c.id}${x.start}`, kind: "GRUP", start: x.start, end: x.end, kid: c.firstName, title: "Grup dersi", sub: `${c.group?.name ?? ""} · ${c.branch.name}` });
      }
    }
    for (const s of slots.filter((s) => s.startsAt.toLocaleDateString("sv-SE", { timeZone: TZ }) === ymd(day))) {
      const kid = children.find((c) => c.id === s.memberId);
      list.push({
        key: s.id, kind: "OZEL", start: hm(s.startsAt), end: hm(new Date(s.startsAt.getTime() + s.durationMin * 60_000)),
        kid: kid?.firstName ?? "", title: "Özel ders", sub: s.coach.name, pending: s.status === "REQUESTED", done: !!s.completedAt,
      });
    }
    return list.sort((a, b) => a.start.localeCompare(b.start));
  }

  const label = (d: Date) => {
    const diff = Math.round((d.getTime() - today.getTime()) / DAY_MS);
    const name = DAYS[(d.getUTCDay() + 6) % 7].long;
    return `${diff === 0 ? "Bugün · " : diff === 1 ? "Yarın · " : ""}${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${name}`;
  };

  function Box({ it }: { it: Item }) {
    const grup = it.kind === "GRUP";
    return (
      <div className={`flex items-center gap-3 rounded-2xl p-3 shadow-sm ${grup ? "bg-white" : "bg-violet-50 ring-1 ring-violet-200"}`}>
        <div className={`flex w-16 shrink-0 flex-col items-center rounded-xl py-1.5 text-white ${grup ? "bg-brand-600" : it.done ? "bg-emerald-700" : "bg-violet-600"}`}>
          <b className="text-[15px] tabular-nums leading-tight">{it.start}</b>
          {it.end && <span className="text-[11px] tabular-nums text-white/80">{it.end}</span>}
        </div>
        <div className="min-w-0 flex-1">
          <p className={`text-sm font-bold ${grup ? "text-brand-700" : "text-violet-800"}`}>
            {it.title}{many && it.kid ? ` · ${it.kid}` : ""}
          </p>
          <p className="truncate text-xs text-slate-600">{grup ? it.sub : `Hoca: ${it.sub}`}</p>
        </div>
        {it.pending && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">Onay bekliyor</span>}
        {it.done && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">✓ Yapıldı</span>}
      </div>
    );
  }

  const selItems = itemsFor(sel);
  const rest = days.filter((d) => d > sel).map((d) => ({ d, items: itemsFor(d) })).filter((x) => x.items.length);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Ders Programı</h1>

      {/* Gün şeridi: bugünden başlar, dokununca o gün açılır */}
      <div className="-mx-4 overflow-x-auto px-4 pb-1">
        <div className="flex gap-2">
          {days.map((d) => {
            const items = itemsFor(d);
            const isSel = ymd(d) === ymd(sel);
            const isToday = ymd(d) === ymd(today);
            return (
              <Link key={ymd(d)} href={`/veli/program?gun=${ymd(d)}`} scroll={false}
                className={`flex w-12 shrink-0 flex-col items-center gap-1 rounded-2xl py-2 ${isSel ? "bg-white text-slate-900 shadow" : "bg-white/10 text-white"}`}>
                <span className={`text-[10px] font-semibold uppercase ${isSel ? "text-slate-500" : "text-white/70"}`}>{isToday ? "Bugün" : DAYS[(d.getUTCDay() + 6) % 7].short}</span>
                <span className="text-lg font-bold leading-none">{d.getUTCDate()}</span>
                <span className="flex h-1.5 gap-0.5">
                  {items.some((i) => i.kind === "GRUP") && <i className={`h-1.5 w-1.5 rounded-full ${isSel ? "bg-brand-600" : "bg-sky-300"}`} />}
                  {items.some((i) => i.kind === "OZEL") && <i className="h-1.5 w-1.5 rounded-full bg-violet-400" />}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
      <div className="flex gap-4 text-xs text-white/80">
        <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-sky-300" />Grup dersi</span>
        <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-violet-400" />Özel ders</span>
      </div>

      <section className="space-y-2">
        <h2 className="font-semibold text-white">{label(sel)}</h2>
        {selItems.length === 0 ? (
          <div className="rounded-2xl bg-white/90 p-4 text-sm text-slate-500">Bu gün ders yok.</div>
        ) : (
          selItems.map((it) => <Box key={it.key} it={it} />)
        )}
      </section>

      {rest.length > 0 && (
        <section className="space-y-2">
          <h2 className="pt-2 text-sm font-semibold uppercase tracking-wide text-white/70">Sonraki günler</h2>
          {rest.map(({ d, items }) => (
            <Link key={ymd(d)} href={`/veli/program?gun=${ymd(d)}`} className="block space-y-2 rounded-2xl bg-white/10 p-2">
              <p className="px-1 text-sm font-semibold text-white">{label(d)}</p>
              {items.map((it) => <Box key={it.key} it={it} />)}
            </Link>
          ))}
        </section>
      )}

      {children.some((c) => !c.group?.schedule?.length) && (
        <p className="text-xs text-white/70">
          {children.filter((c) => !c.group?.schedule?.length).map((c) => c.firstName).join(", ")}: grubun haftalık programı henüz girilmedi.
        </p>
      )}
      {children.length > 0 && (
        <p className="text-xs text-white/60">{children.map((c) => `${c.firstName}: ${c.group?.name ?? "grup yok"} · ${c.branch.name}`).join(" · ")}</p>
      )}
    </div>
  );
}
