import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { PANEL_ROLES, requireUser, trainerScope } from "@/lib/auth";
import { dayKey, fmtDay, fmtTime } from "@/lib/events";
import { DAYS, parseDateInput, todayTR } from "@/lib/profile";
import { statusOf } from "@/lib/private-lessons";
import { approveRequest, assignSlot, cancelLesson, openLessonPackage, openSlots, rejectRequest, removeSlot } from "./actions";

export const metadata: Metadata = { title: "Özel Dersler" };

const HOURS = Array.from({ length: 15 }, (_, i) => `${String(i + 8).padStart(2, "0")}:00`);
const DAY_MS = 86_400_000;

const MSG: Record<string, [string, string]> = {
  onay: ["bg-emerald-50 text-emerald-800", "✓ Talep onaylandı, paketten 1 ders düşüldü."],
  red: ["bg-slate-100 text-slate-700", "Talep reddedildi, saat yeniden boş."],
  atandi: ["bg-emerald-50 text-emerald-800", "✓ Ders takvime yazıldı, paketten 1 ders düşüldü."],
  iptal: ["bg-slate-100 text-slate-700", "Ders iptal edildi, ders pakete geri eklendi."],
  silindi: ["bg-slate-100 text-slate-700", "Boş saat silindi."],
  paket: ["bg-emerald-50 text-emerald-800", "✓ Özel ders paketi açıldı."],
  h_paket: ["bg-red-50 text-red-700", "Sporcunun paketinde ders kalmamış. Önce paket açın."],
  h_saat: ["bg-red-50 text-red-700", "Gün ve en az bir saat seçin."],
  h_yok: ["bg-red-50 text-red-700", "Bu saat değişmiş, sayfa yenilendi."],
  h_paketac: ["bg-red-50 text-red-700", "Sporcu ve paket seçin."],
};

export default async function PrivateLessonsPage({ searchParams }: PageProps<"/panel/ozel-ders">) {
  const user = await requireUser(PANEL_ROLES);
  const scope = await trainerScope(user);
  const isStaff = !scope;
  const sp = await searchParams;
  const s = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");

  const today = todayTR();
  const anchor = parseDateInput(s("hafta")) ?? today;
  const weekStart = new Date(anchor.getTime() - ((anchor.getUTCDay() + 6) % 7) * DAY_MS);
  const ymd = (d: Date) => d.toISOString().slice(0, 10);
  const from = new Date(`${ymd(weekStart)}T00:00:00+03:00`);
  const to = new Date(from.getTime() + 7 * DAY_MS);
  const now = new Date();

  const coaches = await db.coach.findMany({
    where: { clubId: user.clubId, ...(scope ? { id: scope.coachId } : { active: true }) },
    include: { branch: true },
    orderBy: { name: "asc" },
  });
  const coachFilter = scope ? scope.coachId : coaches.find((c) => c.id === s("hoca"))?.id ?? "";
  const slotWhere = { coach: { clubId: user.clubId }, ...(coachFilter ? { coachId: coachFilter } : {}) };
  const branchWhere = scope ? (scope.branchId ? { branchId: scope.branchId } : {}) : {};

  const [slots, pending, packages] = await Promise.all([
    db.coachSlot.findMany({ where: { ...slotWhere, startsAt: { gte: from, lt: to } }, include: { member: true, coach: true }, orderBy: { startsAt: "asc" } }),
    db.coachSlot.findMany({ where: { ...slotWhere, status: "REQUESTED", startsAt: { gt: now } }, include: { member: true, coach: true }, orderBy: { startsAt: "asc" } }),
    db.lessonPackage.findMany({
      where: { clubId: user.clubId, member: { status: "ACTIVE", ...branchWhere } },
      include: { member: { include: { branch: true } }, _count: { select: { uses: true } } },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  // Sporcu bazında paket özeti
  const byMember = new Map<string, { name: string; branch: string; total: number; used: number }>();
  for (const p of packages) {
    const m = byMember.get(p.memberId) ?? { name: `${p.member.firstName} ${p.member.lastName}`, branch: p.member.branch.name, total: 0, used: 0 };
    m.total += p.total;
    m.used += Math.min(p._count.uses, p.total);
    byMember.set(p.memberId, m);
  }
  const pendingCount = new Map<string, number>();
  for (const p of pending) if (p.memberId) pendingCount.set(p.memberId, (pendingCount.get(p.memberId) ?? 0) + 1);
  const pkgRows = [...byMember.entries()].map(([id, m]) => ({ id, ...m, left: m.total - m.used })).sort((a, b) => a.name.localeCompare(b.name, "tr"));
  const assignable = pkgRows.filter((r) => r.left > 0);
  const allMembers = isStaff
    ? await db.member.findMany({ where: { clubId: user.clubId, status: "ACTIVE" }, select: { id: true, firstName: true, lastName: true }, orderBy: [{ firstName: "asc" }, { lastName: "asc" }] })
    : [];

  const q = (extra: Record<string, string>) => {
    const p = new URLSearchParams({ ...(coachFilter && isStaff ? { hoca: coachFilter } : {}), hafta: ymd(weekStart), ...extra });
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k);
    return "/panel/ozel-ders?" + p.toString();
  };
  const backUrl = q({});
  const msgKey = s("ok") || (s("hata") ? `h_${s("hata")}` : "");
  const days = Array.from({ length: 7 }, (_, i) => new Date(weekStart.getTime() + i * DAY_MS));
  const byDay = new Map<string, typeof slots>();
  for (const sl of slots) byDay.set(dayKey(sl.startsAt), [...(byDay.get(dayKey(sl.startsAt)) ?? []), sl]);
  const showCoach = !coachFilter && coaches.length > 1;
  const fmtShort = (d: Date) => d.toLocaleDateString("tr-TR", { timeZone: "UTC", day: "numeric", month: "short" });
  const back = <input type="hidden" name="back" value={backUrl} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Özel Dersler</h1>
        <p className="text-slate-500">
          {scope ? `${scope.coachName} · ders takvimi.` : "Boş saat açın, veli taleplerini onaylayın, sporcuya ders yazın."} Onaylanan her ders paketten 1 ders düşer.
        </p>
      </div>
      {s("eklendi") && <p className="rounded-xl bg-emerald-50 p-4 font-medium text-emerald-800">✓ {s("eklendi")} boş saat açıldı.</p>}
      {msgKey && MSG[msgKey] && <p className={`rounded-xl p-4 font-medium ${MSG[msgKey][0]}`}>{MSG[msgKey][1]}</p>}
      {scope && scope.coachId === "__none__" && <p className="rounded-xl bg-amber-50 p-4 text-amber-900">Hesabınız henüz bir hocaya bağlı değil. Yöneticiye haber verin.</p>}

      <section className="card space-y-3 border-2 border-amber-300">
        <h2 className="text-lg font-semibold">Onay bekleyen talepler {pending.length > 0 && <span className="ml-1 rounded-full bg-amber-500 px-2.5 py-0.5 text-sm text-white">{pending.length}</span>}</h2>
        {pending.length === 0 && <p className="text-sm text-slate-500">Bekleyen talep yok.</p>}
        {pending.map((p) => {
          const pk = p.memberId ? byMember.get(p.memberId) : undefined;
          return (
            <div key={p.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-amber-50 p-3">
              <div className="min-w-48 flex-1">
                <p className="font-semibold">{p.member?.firstName} {p.member?.lastName}</p>
                <p className="text-sm text-slate-600">{fmtDay(p.startsAt)} · {fmtTime(p.startsAt) || "00:00"} · {p.coach.name} · {p.durationMin} dk</p>
                <p className="text-xs text-slate-500">Pakette kalan: {pk ? pk.total - pk.used : 0} ders</p>
              </div>
              <form action={approveRequest.bind(null, p.id)}>{back}<button className="h-12 rounded-xl bg-emerald-600 px-5 font-semibold text-white">Onayla</button></form>
              <form action={rejectRequest.bind(null, p.id)}>{back}<button className="h-12 rounded-xl bg-white px-5 font-semibold text-slate-700 ring-1 ring-slate-300">Reddet</button></form>
            </div>
          );
        })}
      </section>

      <section className="space-y-3">
        {isStaff && coaches.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <Link href={q({ hoca: "" })} className={`rounded-full px-4 py-2 text-sm font-semibold ${!coachFilter ? "bg-violet-600 text-white" : "bg-white ring-1 ring-slate-200"}`}>Tüm hocalar</Link>
            {coaches.map((c) => (
              <Link key={c.id} href={q({ hoca: c.id })} className={`rounded-full px-4 py-2 text-sm font-semibold ${coachFilter === c.id ? "bg-violet-600 text-white" : "bg-white ring-1 ring-slate-200"}`}>{c.name}</Link>
            ))}
          </div>
        )}
        {isStaff && coaches.length === 0 && (
          <p className="card text-slate-500">Henüz hoca yok. <Link href="/panel/hocalar" className="font-medium text-brand-700">Hocalar sayfasından ekleyin ›</Link></p>
        )}
        <div className="flex items-center gap-2">
          <Link href={q({ hafta: ymd(new Date(weekStart.getTime() - 7 * DAY_MS)) })} className="btn-secondary h-11 rounded-xl">‹</Link>
          <b className="flex-1 text-center text-lg">{fmtShort(days[0])} – {fmtShort(days[6])}</b>
          <Link href={q({ hafta: ymd(today) })} className="btn-secondary h-11 rounded-xl text-sm">Bu hafta</Link>
          <Link href={q({ hafta: ymd(new Date(weekStart.getTime() + 7 * DAY_MS)) })} className="btn-secondary h-11 rounded-xl">›</Link>
        </div>
        <div className="flex flex-wrap gap-3 text-xs">
          {(["OPEN", "REQUESTED", "CONFIRMED"] as const).map((k) => (
            <span key={k} className={`rounded-full border px-3 py-1 font-medium ${statusOf(k).cls}`}>{statusOf(k).label}</span>
          ))}
        </div>
        <div className="grid gap-3 lg:grid-cols-7">
          {days.map((d, i) => {
            const list = byDay.get(ymd(d)) ?? [];
            const isToday = ymd(d) === ymd(today);
            return (
              <div key={i} className={`rounded-2xl bg-white p-2 ring-1 ${isToday ? "ring-2 ring-violet-500" : "ring-slate-200"}`}>
                <p className="mb-2 px-1 text-sm font-semibold text-slate-600">{DAYS[i].short} {fmtShort(d)}</p>
                {list.length === 0 && <p className="px-1 pb-1 text-xs text-slate-400">—</p>}
                <div className="space-y-2">
                  {list.map((sl) => {
                    const st = statusOf(sl.status);
                    const past = sl.startsAt < now;
                    return (
                      <div key={sl.id} className={`rounded-xl border p-2 text-sm ${st.cls} ${past ? "opacity-60" : ""}`}>
                        <p className="font-bold">{fmtTime(sl.startsAt) || "00:00"} <span className="font-normal">· {sl.durationMin} dk</span></p>
                        {showCoach && <p className="text-xs">{sl.coach.name}</p>}
                        <p className="text-xs font-medium">{sl.member ? `${sl.member.firstName} ${sl.member.lastName}` : st.label}</p>
                        {sl.status === "REQUESTED" && <p className="text-xs">Onay bekliyor</p>}
                        {sl.status === "CONFIRMED" && past && <p className="text-xs">Yapıldı sayıldı</p>}
                        {!past && sl.status === "OPEN" && (
                          <details className="mt-1">
                            <summary className="cursor-pointer text-xs font-semibold text-violet-700">Sporcu yaz</summary>
                            <form action={assignSlot.bind(null, sl.id)} className="mt-1 space-y-1">
                              {back}
                              <select name="memberId" required className="input h-10 w-full text-xs">
                                <option value="">Sporcu seçin</option>
                                {assignable.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.left})</option>)}
                              </select>
                              <button className="h-9 w-full rounded-lg bg-violet-600 text-xs font-semibold text-white">Yaz (1 ders düşer)</button>
                            </form>
                            <form action={removeSlot.bind(null, sl.id)} className="mt-1">{back}<button className="text-xs text-slate-500 underline">Boş saati sil</button></form>
                          </details>
                        )}
                        {!past && sl.status === "REQUESTED" && (
                          <div className="mt-1 flex gap-1">
                            <form action={approveRequest.bind(null, sl.id)} className="flex-1">{back}<button className="h-9 w-full rounded-lg bg-emerald-600 text-xs font-semibold text-white">Onayla</button></form>
                            <form action={rejectRequest.bind(null, sl.id)} className="flex-1">{back}<button className="h-9 w-full rounded-lg bg-white text-xs font-semibold ring-1 ring-slate-300">Reddet</button></form>
                          </div>
                        )}
                        {!past && sl.status === "CONFIRMED" && (
                          <details className="mt-1">
                            <summary className="cursor-pointer text-xs text-slate-600">İptal</summary>
                            <form action={cancelLesson.bind(null, sl.id)} className="mt-1">{back}<button className="h-9 w-full rounded-lg bg-white text-xs font-semibold text-red-700 ring-1 ring-red-300">Dersi iptal et (pakete iade)</button></form>
                          </details>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {coaches.length > 0 && (
        <form action={openSlots} className="card space-y-4">
          <h2 className="text-lg font-semibold">Boş Saat Aç</h2>
          {back}
          <div className="grid gap-3 sm:grid-cols-4">
            {isStaff && (
              <div>
                <label className="label">Hoca *</label>
                <select name="coachId" required defaultValue={coachFilter || (coaches.length === 1 ? coaches[0].id : "")} className="input h-12">
                  <option value="">Seçin</option>
                  {coaches.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
            )}
            <div><label className="label">Gün *</label><input type="date" name="date" required defaultValue={ymd(today)} className="input h-12" /></div>
            <div>
              <label className="label">Ders süresi</label>
              <select name="duration" defaultValue="60" className="input h-12">
                <option value="30">30 dk</option><option value="45">45 dk</option><option value="60">60 dk</option><option value="90">90 dk</option>
              </select>
            </div>
            <div>
              <label className="label">Tekrar</label>
              <select name="weeks" defaultValue="1" className="input h-12">
                <option value="1">Sadece bu gün</option><option value="4">4 hafta her hafta</option><option value="8">8 hafta her hafta</option><option value="12">12 hafta her hafta</option>
              </select>
            </div>
          </div>
          <div>
            <label className="label">Saatler (birden fazla seçebilirsiniz)</label>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
              {HOURS.map((h) => (
                <label key={h} className="flex h-12 cursor-pointer items-center justify-center rounded-xl border-2 border-slate-200 font-semibold text-slate-600 has-checked:border-violet-600 has-checked:bg-violet-600 has-checked:text-white">
                  <input type="checkbox" name="time" value={h} className="sr-only" />{h}
                </label>
              ))}
            </div>
          </div>
          <button className="btn-primary h-14 w-full rounded-2xl text-lg">Boş Saatleri Aç</button>
        </form>
      )}

      {isStaff && (
        <form action={openLessonPackage} className="card space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Özel Ders Paketi Aç</h2>
            <p className="text-sm text-slate-500">Veli ödemeyi yaptıktan sonra paketi buradan açın. Paket olmadan ders yazılamaz ve veli talep edemez. Borç yazılmaz.</p>
          </div>
          {back}
          <div className="grid gap-3 sm:grid-cols-3 sm:items-end">
            <div className="sm:col-span-2">
              <label className="label">Sporcu *</label>
              <select name="memberId" required className="input h-12">
                <option value="">Sporcu seçin</option>
                {allMembers.map((m) => <option key={m.id} value={m.id}>{m.firstName} {m.lastName}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[10, 20].map((n) => (
                <label key={n} className="flex h-12 cursor-pointer items-center justify-center rounded-xl border-2 border-slate-200 font-semibold has-checked:border-violet-600 has-checked:bg-violet-600 has-checked:text-white">
                  <input type="radio" name="size" value={n} defaultChecked={n === 10} className="sr-only" />{n === 20 ? "20'li" : "10'lu"}
                </label>
              ))}
            </div>
          </div>
          <button className="btn-primary h-12 w-full rounded-xl">Paketi Aç</button>
        </form>
      )}

      <section className="card space-y-3">
        <h2 className="text-lg font-semibold">Ders Paketleri</h2>
        {pkgRows.length === 0 ? (
          <p className="text-sm text-slate-500">Açık paket yok.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-slate-500">
                <tr><th className="py-2">Sporcu</th><th>Şube</th><th className="text-right">Paket</th><th className="text-right">Yapılan</th><th className="text-right">Kalan</th><th className="text-right">Bekleyen talep</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pkgRows.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 font-medium">{isStaff ? <Link href={`/panel/uyeler/${r.id}`} className="text-brand-700">{r.name}</Link> : r.name}</td>
                    <td className="text-slate-500">{r.branch}</td>
                    <td className="text-right">{r.total}</td>
                    <td className="text-right">{r.used}</td>
                    <td className={`text-right font-bold ${r.left > 0 ? "text-violet-700" : "text-red-600"}`}>{r.left}</td>
                    <td className="text-right">{pendingCount.get(r.id) ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
