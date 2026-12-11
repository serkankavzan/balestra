import { splitGroupName } from "@/components/group-name";
import { fmtDate } from "@/components/format";
import { parseSchedule } from "@/lib/events";
import type { Metadata } from "next";
import { cityColor } from "@/lib/branch-color";
import { AttendanceSaveButton } from "./save-button";
import Link from "next/link";
import { db } from "@/lib/db";
import { PANEL_ROLES, requireUser, trainerScope } from "@/lib/auth";
import { addDays, DAYS, isoDay, parseDateInput, todayTR } from "@/lib/profile";
import { addAttendanceGuest, removeAttendanceGuest, saveAttendance, setAttendance } from "../actions";

export const metadata: Metadata = { title: "Yoklama" };

export default async function AttendancePage({ searchParams }: PageProps<"/panel/yoklama">) {
  const user = await requireUser(PANEL_ROLES);
  const scope = await trainerScope(user);
  const branchOnly = scope?.branchId ? { branchId: scope.branchId } : {};
  const sp = await searchParams;
  // ?ders=id1,id2 (ortak ders) — eski ?grup=id bağlantıları da çalışır
  const lessonIds = (typeof sp.ders === "string" ? sp.ders : typeof sp.grup === "string" ? sp.grup : "").split(",").filter(Boolean);
  const date = parseDateInput(typeof sp.tarih === "string" ? sp.tarih : null) ?? todayTR();
  const ymd = date.toISOString().slice(0, 10);
  const dayName = DAYS[isoDay(date) - 1].long;

  if (!lessonIds.length) {
    // Günün dersleri ders programından gelir; aynı şubede aynı gün ve saatte olan gruplar tek (ortak) derstir (Serkan 2026-12-11)
    const branches = await db.branch.findMany({
      where: { clubId: user.clubId, ...(scope?.branchId ? { id: scope.branchId } : {}) },
      include: { groups: { include: { members: { where: { status: "ACTIVE" }, select: { id: true } } }, orderBy: { name: "asc" } } },
      orderBy: { name: "asc" },
    });
    const day = isoDay(date);
    const lessons = branches.flatMap((b) => {
      const map = new Map<string, { key: string; branch: typeof b; start: string; end: string; groups: (typeof b.groups)[number][] }>();
      for (const g of b.groups) {
        for (const x of parseSchedule(g.schedule)) {
          if (x.day !== day) continue;
          const k = `${b.id}|${x.start}|${x.end}`;
          const cur = map.get(k) ?? { key: k, branch: b, start: x.start, end: x.end, groups: [] };
          cur.groups.push(g);
          map.set(k, cur);
        }
      }
      return [...map.values()];
    }).sort((x, y) => x.start.localeCompare(y.start) || x.branch.name.localeCompare(y.branch.name, "tr"));
    const allIds = lessons.flatMap((l) => l.groups.flatMap((g) => g.members.map((m) => m.id)));
    const att = await db.attendance.findMany({ where: { date, memberId: { in: allIds } }, select: { memberId: true, present: true } });
    const attBy = new Map(att.map((x) => [x.memberId, x.present]));
    const week = Array.from({ length: 7 }, (_, i) => addDays(date, i - ((isoDay(date) + 6) % 7)));
    const dayHref = (d: Date) => `/panel/yoklama?tarih=${d.toISOString().slice(0, 10)}`;
    const today = todayTR().toISOString().slice(0, 10);
    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-bold">Yoklama</h1>
          <p className="text-slate-500">{fmtDate(date)} {dayName} · ders programındaki dersler</p>
        </div>
        <div className="flex items-center gap-1">
          <Link href={dayHref(addDays(date, -7))} className="flex h-14 w-9 shrink-0 items-center justify-center rounded-xl bg-white/80 text-xl font-bold text-slate-600" aria-label="Önceki hafta">‹</Link>
          <div className="grid flex-1 grid-cols-7 gap-1">
            {week.map((d) => {
              const k = d.toISOString().slice(0, 10);
              const sel = k === ymd;
              return (
                <Link key={k} href={dayHref(d)} className={`flex h-14 flex-col items-center justify-center rounded-xl text-xs font-semibold ${sel ? "bg-brand-600 text-white" : "bg-white text-slate-700"} ${k === today && !sel ? "ring-2 ring-brand-500" : ""}`}>
                  <span>{DAYS[isoDay(d) - 1].short}</span>
                  <span className="text-base">{d.getUTCDate()}</span>
                </Link>
              );
            })}
          </div>
          <Link href={dayHref(addDays(date, 7))} className="flex h-14 w-9 shrink-0 items-center justify-center rounded-xl bg-white/80 text-xl font-bold text-slate-600" aria-label="Sonraki hafta">›</Link>
        </div>

        {lessons.length === 0 && <p className="card text-center text-slate-500">{dayName} günü programda ders yok.</p>}
        <div className="space-y-3">
          {lessons.map((l) => {
            const ids = l.groups.flatMap((g) => g.members.map((m) => m.id));
            const done = ids.filter((id) => attBy.has(id)).length;
            const came = ids.filter((id) => attBy.get(id)).length;
            const c = cityColor(l.branch.name);
            const names = l.groups.map((g) => splitGroupName(g.name)[0]);
            return (
              <Link key={l.key} href={`/panel/yoklama?ders=${l.groups.map((g) => g.id).join(",")}&tarih=${ymd}`}
                className={`flex items-center gap-4 rounded-2xl p-4 shadow-sm active:scale-[0.99] ${c.tile}`}>
                <div className="w-16 shrink-0 text-center">
                  <p className="text-xl font-black leading-none">{l.start}</p>
                  <p className="text-xs opacity-70">{l.end}</p>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-lg font-bold leading-tight">{names.join(" + ")}</p>
                  <p className="text-sm opacity-80">{splitGroupName(l.groups[0].name)[1] || l.branch.name}{l.groups.length > 1 && " · ortak ders"} · {ids.length} sporcu</p>
                </div>
                {done > 0 ? (
                  <span className="shrink-0 rounded-full bg-emerald-600 px-3 py-1 text-sm font-bold text-white">✓ {came}/{ids.length}</span>
                ) : (
                  <span className="shrink-0 rounded-full bg-white px-3 py-1 text-sm font-semibold text-slate-600 ring-1 ring-slate-200">Yoklama al ›</span>
                )}
              </Link>
            );
          })}
        </div>

        <details className="card">
          <summary className="cursor-pointer font-semibold text-slate-700">Programda olmayan bir grup için yoklama</summary>
          <div className="mt-3 space-y-3">
            {branches.map((b) => (
              <div key={b.id} className="flex flex-wrap gap-2">
                {b.groups.map((g) => (
                  <Link key={g.id} href={`/panel/yoklama?ders=${g.id}&tarih=${ymd}`} className={`rounded-xl px-3 py-2 text-sm font-semibold ${cityColor(b.name).soft}`}>{g.name}</Link>
                ))}
              </div>
            ))}
          </div>
        </details>
      </div>
    );
  }

  const groups = await db.trainingGroup.findMany({ where: { id: { in: lessonIds }, clubId: user.clubId, ...branchOnly }, include: { branch: true }, orderBy: { name: "asc" } });
  if (!groups.length) return <p className="card">Ders bulunamadı. <Link href="/panel/yoklama" className="text-brand-700">Geri dön</Link></p>;
  const multiGroup = groups.length > 1;
  const slot = parseSchedule(groups[0].schedule).find((x) => x.day === isoDay(date));
  const title = `${groups.map((g) => splitGroupName(g.name)[0]).join(" + ")} ${splitGroupName(groups[0].name)[1]}`.trim();
  const members = await db.member.findMany({
    where: { groupId: { in: groups.map((g) => g.id) }, status: "ACTIVE" },
    include: { attendance: { where: { date } }, group: true },
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
  });
  const lessonKey = groups.map((g) => g.id).sort().join(",");
  const [guests, others] = await Promise.all([
    db.attendanceGuest.findMany({ where: { clubId: user.clubId, date, lesson: lessonKey }, include: { member: { include: { group: true } } }, orderBy: { createdAt: "asc" } }),
    db.member.findMany({
      where: { clubId: user.clubId, status: "ACTIVE", OR: [{ groupId: null }, { groupId: { notIn: groups.map((g) => g.id) } }] },
      include: { group: true, branch: true },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    }),
  ]);
  const guestIds = new Set(guests.map((g) => g.memberId).filter(Boolean));
  const groupTag = (m: (typeof members)[number]) => (multiGroup && m.group ? splitGroupName(m.group.name)[0] : null);
  const taken = members.some((m) => m.attendance.length > 0);
  const back = `/panel/yoklama?ders=${groups.map((g) => g.id).join(",")}&tarih=${ymd}`;
  const saved = typeof sp.kaydedildi === "string" ? sp.kaydedildi : null;
  const came = members.filter((m) => m.attendance[0]?.present);
  const missed = members.filter((m) => m.attendance[0] && !m.attendance[0].present);
  // Seçim ekranında yalnızca henüz "geldi" işaretlenmemiş sporcular kalır; seçimler her kayıttan sonra temizlenir.
  const pickable = members.filter((m) => !m.attendance[0]?.present);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href={`/panel/yoklama?tarih=${ymd}`} className="text-sm text-brand-700">‹ Günün dersleri</Link>
          <h1 className="text-2xl font-bold">{title} yoklaması</h1>
          <p className="text-slate-500">{fmtDate(date)} {dayName}{slot && ` · ${slot.start}–${slot.end}`}{multiGroup && " · ortak ders"} · {members.length} sporcu{taken && " · yoklama alındı"}</p>
        </div>
        <form className="flex gap-2">
          <input type="hidden" name="ders" value={groups.map((g) => g.id).join(",")} />
          <input type="date" name="tarih" defaultValue={ymd} className="input h-12 w-44" aria-label="Tarih" />
          <button className="btn-secondary h-12">Göster</button>
        </form>
      </div>
      {pickable.length > 0 && (
        <form key={`${saved ?? ""}-${came.length}`} action={saveAttendance} className="space-y-4">
          <input type="hidden" name="date" value={ymd} />
          <input type="hidden" name="back" value={back} />
          <p className="text-sm text-slate-500">{taken ? "Sonradan gelen olursa dokunup tekrar kaydedin." : "Gelen sporculara dokunun (yeşil = geldi)."}</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {pickable.map((m) => {
              const expected = m.trainingDays.includes(isoDay(date));
              return (
                <label key={m.id} className="flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl border-2 border-slate-200 bg-white p-4 text-lg font-semibold has-checked:border-emerald-600 has-checked:bg-emerald-600 has-checked:text-white">
                  <input type="hidden" name="memberId" value={m.id} />
                  <input type="checkbox" name="present" value={m.id} className="h-6 w-6 accent-white" />
                  <span className="flex-1">{m.firstName} {m.lastName}{groupTag(m) && <span className="block text-xs font-medium opacity-70">{groupTag(m)}</span>}</span>
                  {expected && <span className="rounded-full bg-black/10 px-2 py-0.5 text-xs font-medium">günü</span>}
                </label>
              );
            })}
          </div>
          <AttendanceSaveButton saved={saved} />
        </form>
      )}
      {/* Misafir: başka gruptan sporcu ya da kulüp dışından biri (Serkan 2026-12-11); normal listede görünmez */}
      <section className="card space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold">🙋 Misafirler {guests.length > 0 && `(${guests.length})`}</h2>
        </div>
        {guests.length > 0 && (
          <ul className="divide-y divide-slate-100">
            {guests.map((g) => (
              <li key={g.id} className="flex items-center justify-between gap-2 py-2">
                <span className="font-medium">
                  {g.member ? `${g.member.firstName} ${g.member.lastName}` : g.name}
                  <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                    {g.member ? (g.member.group?.name ?? "Balestra") : g.fromClub ? `${g.fromClub} kulübünden` : "kulüp dışı"}
                  </span>
                </span>
                <form action={removeAttendanceGuest.bind(null, g.id, back)}>
                  <button className="rounded-lg px-2 py-1 text-xs text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50">Kaldır</button>
                </form>
              </li>
            ))}
          </ul>
        )}
        <details>
          <summary className="inline-flex h-11 cursor-pointer items-center rounded-xl bg-amber-500 px-4 font-semibold text-white">➕ Misafir ekle</summary>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <form action={addAttendanceGuest} className="space-y-2 rounded-xl bg-slate-50 p-3">
              <input type="hidden" name="date" value={ymd} />
              <input type="hidden" name="lesson" value={lessonKey} />
              <input type="hidden" name="back" value={back} />
              <p className="text-sm font-semibold">Başka gruptan sporcu</p>
              <select name="memberId" required className="input h-12 w-full" defaultValue="">
                <option value="" disabled>Sporcu seçin…</option>
                {others.filter((m) => !guestIds.has(m.id)).map((m) => (
                  <option key={m.id} value={m.id}>{m.firstName} {m.lastName} · {m.group?.name ?? m.branch.name}</option>
                ))}
              </select>
              <button className="btn-primary h-11 w-full">Ekle (geldi)</button>
            </form>
            <form action={addAttendanceGuest} className="space-y-2 rounded-xl bg-slate-50 p-3">
              <input type="hidden" name="date" value={ymd} />
              <input type="hidden" name="lesson" value={lessonKey} />
              <input type="hidden" name="back" value={back} />
              <p className="text-sm font-semibold">Kulüp dışından</p>
              <input name="name" required placeholder="Ad soyad" className="input h-12 w-full" />
              <input name="fromClub" placeholder="Hangi kulüpten?" className="input h-12 w-full" />
              <button className="btn-primary h-11 w-full">Ekle</button>
            </form>
          </div>
        </details>
      </section>

      {members.length === 0 && <p className="card text-slate-500">Bu derste aktif sporcu yok.</p>}
      {taken && (
        <div className="grid gap-4 sm:grid-cols-2">
          <section className="card space-y-2">
            <h2 className="text-lg font-bold text-emerald-700">✓ Gelenler ({came.length})</h2>
            {came.length === 0 && <p className="text-sm text-slate-500">Kimse işaretlenmedi.</p>}
            <ul className="divide-y divide-slate-100">
              {came.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2 py-2">
                  <span className="font-medium">{m.firstName} {m.lastName}{groupTag(m) && <span className="ml-1 text-xs text-slate-400">{groupTag(m)}</span>}</span>
                  <form action={setAttendance.bind(null, m.id, ymd, false, back)}>
                    <button className="rounded-lg px-2 py-1 text-xs text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50">Gelmedi yap</button>
                  </form>
                </li>
              ))}
            </ul>
          </section>
          <section className="card space-y-2">
            <h2 className="text-lg font-bold text-red-600">✗ Gelmeyenler ({missed.length})</h2>
            {missed.length === 0 && <p className="text-sm text-slate-500">Herkes geldi.</p>}
            <ul className="divide-y divide-slate-100">
              {missed.map((m) => (
                <li key={m.id} className="py-2 font-medium">{m.firstName} {m.lastName}{groupTag(m) && <span className="ml-1 text-xs text-slate-400">{groupTag(m)}</span>}</li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
