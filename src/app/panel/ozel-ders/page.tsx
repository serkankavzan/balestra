import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { PANEL_ROLES, requireUser, trainerScope } from "@/lib/auth";
import { fmtDay, fmtTime } from "@/lib/events";
import { DAYS, parseDateInput, todayTR } from "@/lib/profile";
import { canCancelLesson, statusOf, TRAINER_CANCEL_HOURS } from "@/lib/private-lessons";
import { coachColor } from "@/lib/coach-color";
import { SubmitButton } from "@/components/submit-button";
import { Toast } from "@/components/toast";
import { CoachAvatar } from "@/components/coach-avatar";
import { MonthCalendar, WeekCalendar, trMinutes } from "./calendar";
import { addPastLesson, approveRequest, assignSlot, cancelLesson, openLessonPackage, openSlots, rejectRequest, removeSlot, saveLessonNote, completeLesson } from "./actions";

export const metadata: Metadata = { title: "Özel Dersler" };

const TIMES = Array.from({ length: 31 }, (_, i) => { const m = 7 * 60 + i * 30; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; });
const DAY_MS = 86_400_000;

const MSG: Record<string, [string, string]> = {
  onay: ["bg-emerald-50 text-emerald-800", "✓ Talep onaylandı, paketten 1 ders düşüldü."],
  red: ["bg-slate-100 text-slate-700", "Talep reddedildi, saat yeniden boş."],
  atandi: ["bg-emerald-50 text-emerald-800", "✓ Ders takvime yazıldı, paketten 1 ders düşüldü."],
  iptal: ["bg-slate-100 text-slate-700", "Ders iptal edildi, ders pakete geri eklendi."],
  silindi: ["bg-slate-100 text-slate-700", "Boş saat silindi."],
  paket: ["bg-emerald-50 text-emerald-800", "✓ Özel ders paketi açıldı."],
  h_paket: ["bg-red-50 text-red-700", "Paket hakkı bitti. Ders yazmak için önce yeni paket açın."],
  h_saat: ["bg-red-50 text-red-700", "Gün seçin; bitiş saati başlangıçtan sonra olmalı."],
  h_yok: ["bg-red-50 text-red-700", "Bu saat değişmiş, sayfa yenilendi."],
  h_paketac: ["bg-red-50 text-red-700", "Sporcu ve paket seçin."],
  tamam: ["bg-emerald-50 text-emerald-800", "✓ Ders tamamlandı. Şimdi \"Ders Hakkında\" notunu yazabilirsiniz."],
  h_tamam: ["bg-red-50 text-red-700", "Ders saati başlamadan tamamlandı denemez."],
  not: ["bg-emerald-50 text-emerald-800", "✓ Gönderildi. Ders notu velinin hesabında görünüyor."],
  h_not: ["bg-red-50 text-red-700", "Not yalnızca onaylı derslere yazılabilir."],
  gecmis: ["bg-emerald-50 text-emerald-800", "✓ Geçmiş ders eklendi ve yapıldı işaretlendi; paketten 1 ders düştü. Hoca ders notunu yazınca veliye gider."],
  h_gecmis: ["bg-red-50 text-red-700", "Geçmiş ders eklenemedi: tarih/saat geçmişte olmalı ve o saatte hocanın başka dersi olmamalı."],
  h_gec: ["bg-red-50 text-red-700", "Derse 6 saatten az kaldı, antrenör iptal edemez. Yönetici iptal edebilir."],
};

export default async function PrivateLessonsPage({ searchParams }: PageProps<"/panel/ozel-ders">) {
  const user = await requireUser(PANEL_ROLES);
  const scope = await trainerScope(user);
  const isStaff = !scope;
  const sp = await searchParams;
  const s = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");

  const today = todayTR();
  // Google Takvim gibi: Gün / 3 Gün / Hafta. Antrenör telefonda 3 günle açar, yönetici haftayla.
  const g = s("gorunum");
  const view: "gun" | "3gun" | "hafta" | "ay" = g === "gun" || g === "3gun" || g === "hafta" || g === "ay" ? g : scope ? "3gun" : "hafta";
  const dayView = view === "gun";
  const monthView = view === "ay";
  const anchor = parseDateInput(s("hafta")) ?? today;
  const monthStart = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), 1));
  const nextMonth = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 1));
  const prevMonth = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() - 1, 1));
  const mondayOf = (d: Date) => new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY_MS);
  const weekStart = view === "hafta" ? mondayOf(anchor) : monthView ? mondayOf(monthStart) : anchor;
  const span = view === "gun" ? 1 : view === "3gun" ? 3 : view === "hafta" ? 7 : Math.ceil((nextMonth.getTime() - weekStart.getTime()) / DAY_MS / 7) * 7;
  const ymd = (d: Date) => d.toISOString().slice(0, 10);
  const from = new Date(`${ymd(weekStart)}T00:00:00+03:00`);
  const to = new Date(from.getTime() + span * DAY_MS);
  const now = new Date();

  const coaches = await db.coach.findMany({
    where: { clubId: user.clubId, ...(scope ? { id: scope.coachId } : { active: true, userId: { not: null } }) },
    include: { branch: true },
    orderBy: { name: "asc" },
  });
  const me = scope ? coaches[0] : undefined;
  const coachFilter = scope ? scope.coachId : coaches.find((c) => c.id === s("hoca"))?.id ?? "";
  const slotWhere = { coach: { clubId: user.clubId }, ...(coachFilter ? { coachId: coachFilter } : {}) };
  const branchWhere = scope ? (scope.branchId ? { branchId: scope.branchId } : {}) : {};

  const [slots, pending, packages, toComplete] = await Promise.all([
    db.coachSlot.findMany({ where: { ...slotWhere, startsAt: { gte: from, lt: to } }, include: { member: true, coach: true }, orderBy: { startsAt: "asc" } }),
    db.coachSlot.findMany({ where: { ...slotWhere, status: "REQUESTED", startsAt: { gt: now } }, include: { member: true, coach: true }, orderBy: { startsAt: "asc" } }),
    db.lessonPackage.findMany({
      where: { clubId: user.clubId, member: { status: "ACTIVE", ...branchWhere } },
      include: { member: { include: { branch: true } }, _count: { select: { uses: true } } },
      orderBy: { createdAt: "asc" },
    }),
    db.coachSlot.findMany({
      where: { ...slotWhere, status: "CONFIRMED", OR: [{ completedAt: null }, { lessonNote: null }], memberId: { not: null }, startsAt: { lte: now, gte: new Date(now.getTime() - 60 * DAY_MS) } },
      include: { member: true, coach: true },
      orderBy: { startsAt: "desc" },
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
    const p = new URLSearchParams({ ...(coachFilter && isStaff ? { hoca: coachFilter } : {}), hafta: ymd(monthView ? monthStart : weekStart), gorunum: view, ...extra });
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k);
    return "/panel/ozel-ders?" + p.toString();
  };
  const backUrl = q({});
  const msgKey = s("ok") || (s("hata") ? `h_${s("hata")}` : "");
  const days = Array.from({ length: span }, (_, i) => new Date(weekStart.getTime() + i * DAY_MS));
  const showCoach = !coachFilter && coaches.length > 1;
  const sel = slots.find((x) => x.id === s("slot"));
  const monthTitle = (() => {
    const a = days[0], b = days[days.length - 1];
    const f = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("tr-TR", { timeZone: "UTC", ...o });
    if (dayView) return f(a, { day: "numeric", month: "long", weekday: "long" });
    if (monthView) return f(monthStart, { month: "long", year: "numeric" });
    return a.getUTCMonth() === b.getUTCMonth() ? f(a, { month: "long", year: "numeric" }) : `${f(a, { month: "short" })} – ${f(b, { month: "short", year: "numeric" })}`;
  })();
  const back = <input type="hidden" name="back" value={backUrl} />;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        {me && <CoachAvatar coach={me} size={72} />}
        <div>
        <h1 className="text-2xl font-bold">Özel Dersler</h1>
        <p className="text-slate-500">
          {scope ? `${scope.coachName} · ders takvimi.` : "Boş saat açın, veli taleplerini onaylayın, sporcuya ders yazın."} Onaylanan her ders paketten 1 ders düşer.
        </p>
        </div>
      </div>
      {msgKey === "not" && (
        <Toast>✓ Gönderildi · ders notu veliye iletildi</Toast>
      )}
      {s("eklendi") && <p className="rounded-xl bg-emerald-50 p-4 font-medium text-emerald-800">✓ {s("eklendi")} boş saat açıldı.</p>}
      {msgKey === "atandi" && s("n") ? (
        <p className="rounded-xl bg-emerald-50 p-4 font-medium text-emerald-800">
          ✓ {s("n")} ders takvime yazıldı, paketten {s("n")} ders düşüldü.
          {Number(s("dolu")) > 0 && <span className="block text-amber-800">{s("dolu")} haftada o saat dolu olduğu için atlandı.</span>}
          {Number(s("eksik")) > 0 && <span className="block text-red-700">Paket hakkı bitti, burada durduruldu ({s("eksik")} hafta yazılmadı). Devam etmek için yeni paket açılmalı.</span>}
        </p>
      ) : msgKey && MSG[msgKey] && <p className={`rounded-xl p-4 font-medium ${MSG[msgKey][0]}`}>{MSG[msgKey][1]}</p>}
      {scope && scope.coachId === "__none__" && <p className="rounded-xl bg-amber-50 p-4 text-amber-900">Hesabınız henüz bir hocaya bağlı değil. Yöneticiye haber verin.</p>}

      {toComplete.length > 0 && (
        <section className="space-y-2 rounded-2xl border-2 border-emerald-400 bg-white p-4">
          <h2 className="text-lg font-semibold">Tamamlanmayı / not bekleyen dersler ({toComplete.length})</h2>
          <p className="text-sm text-slate-500">Dersi açın: yapıldıysa &quot;Ders Tamamlandı&quot;ya basın, sonra &quot;Ders Hakkında&quot; notunu yazıp veliye gönderin. Yöneticinin geçmişe eklediği dersler de burada not bekler.</p>
          <div className="flex flex-wrap gap-2">
            {toComplete.map((x) => {
              const d = x.startsAt.toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });
              return (
                <Link key={x.id} href={"/panel/ozel-ders?" + new URLSearchParams({ ...(isStaff && coachFilter ? { hoca: coachFilter } : {}), hafta: d, slot: x.id }).toString()} scroll={false}
                  className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-900 ring-1 ring-emerald-300">
                  {x.completedAt ? "📝 " : "⏳ "}{fmtDay(x.startsAt)} {x.startsAt.toLocaleTimeString("tr-TR", { timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit" })} · {x.member?.firstName} {x.member?.lastName}{showCoach ? ` · ${x.coach.name}` : ""}
                  <span className="ml-1 text-xs font-normal text-emerald-700">{x.completedAt ? "not bekliyor" : "tamamlanmadı"}</span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {pending.length > 0 && <section className="card space-y-3 border-2 border-amber-300">
        <h2 className="text-lg font-semibold">Onay bekleyen talepler {pending.length > 0 && <span className="ml-1 rounded-full bg-amber-500 px-2.5 py-0.5 text-sm text-white">{pending.length}</span>}</h2>
        {pending.map((p) => {
          const pk = p.memberId ? byMember.get(p.memberId) : undefined;
          return (
            <div key={p.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-amber-50 p-3">
              <CoachAvatar coach={p.coach} size={44} />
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
      </section>}

      <section className="space-y-3">
        {isStaff && coaches.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <Link href={q({ hoca: "", slot: "" })} className={`rounded-full px-4 py-2 text-sm font-semibold ${!coachFilter ? "bg-slate-900 text-white" : "bg-white ring-1 ring-slate-200"}`}>Tüm hocalar</Link>
            {coaches.map((c) => (
              <Link key={c.id} href={q({ hoca: c.id, slot: "" })}
                style={coachFilter === c.id ? { background: coachColor(c), color: "white" } : { boxShadow: `inset 0 0 0 2px ${coachColor(c)}` }}
                className="flex items-center gap-2 rounded-full bg-white py-1 pl-1 pr-4 text-sm font-semibold">
                <CoachAvatar coach={c} size={30} ring={false} />{c.name}
              </Link>
            ))}
          </div>
        )}
        {isStaff && coaches.length === 0 && (
          <p className="card text-slate-500">Henüz girişi olan antrenör yok. <Link href="/panel/kullanicilar" className="font-medium text-brand-700">Kullanıcılar › Antrenör ile hesap açın ›</Link></p>
        )}
        {!sel && coaches.length > 0 && (
          <a href="#bos-saat" aria-label="Boş saat aç"
            className={`fixed z-30 ${scope ? "" : "right-5"} flex h-16 ${scope ? "bottom-24 right-[max(1.25rem,calc(50%-14.75rem))]" : "bottom-6"} items-center gap-2 rounded-2xl bg-white px-5 text-lg font-semibold text-violet-700 shadow-[0_6px_20px_rgba(0,0,0,0.3)]`}>
            <span className="text-3xl leading-none">+</span> Boş saat
          </a>
        )}
        {sel && (() => {
          const st = statusOf(sel.status);
          const past = sel.startsAt < now;
          const pk = sel.memberId ? byMember.get(sel.memberId) : undefined;
          const m0 = trMinutes(sel.startsAt);
          const t = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
          return (
            <div className={`fixed inset-x-0 bottom-0 z-40 mx-auto max-h-[85dvh] ${scope ? "max-w-lg" : "max-w-3xl"} space-y-3 overflow-y-auto rounded-t-3xl border-t-8 bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_-10px_40px_rgba(0,0,0,0.35)]`} style={{ borderColor: coachColor(sel.coach) }}>
              <div className="flex items-start gap-3">
                <CoachAvatar coach={sel.coach} size={52} />
                <div className="flex-1">
                  <p className="text-lg font-bold">{fmtDay(sel.startsAt)} · {t(m0)}–{t(m0 + sel.durationMin)}</p>
                  <p className="text-slate-600">{sel.coach.name} · {sel.completedAt ? <span className="rounded-full bg-emerald-700 px-2 py-0.5 text-xs font-semibold text-white">✓ Ders yapıldı</span> : <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${st.cls}`}>{st.label}</span>}</p>
                  {sel.member && <p className="font-semibold">{sel.member.firstName} {sel.member.lastName} <span className="text-sm font-normal text-slate-500">· pakette kalan {pk ? pk.total - pk.used : 0}</span></p>}
                  {past && sel.status === "CONFIRMED" && !sel.completedAt && <p className="text-sm text-slate-500">Ders saati geldi. Ders yapıldıysa &quot;Ders Tamamlandı&quot;ya basın.</p>}
                </div>
                <Link href={q({ slot: "" })} scroll={false} className="text-2xl text-slate-400" aria-label="Kapat">×</Link>
              </div>
              {!past && sel.status === "OPEN" && (
                <div className="flex flex-wrap items-end gap-2">
                  <form action={assignSlot.bind(null, sel.id)} className="flex flex-1 flex-wrap gap-2">
                    {back}
                    <select name="memberId" required className="input h-12 min-w-56 flex-1">
                      <option value="">Sporcu seçin (paketi olanlar)</option>
                      {assignable.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.left} ders)</option>)}
                    </select>
                    <select name="weeks" defaultValue="1" className="input h-12 w-48" aria-label="Tekrar">
                      <option value="1">Sadece bu ders</option>
                      <option value="4">4 hafta aynı gün ve saat</option>
                      <option value="8">8 hafta aynı gün ve saat</option>
                      <option value="12">12 hafta aynı gün ve saat</option>
                    </select>
                    <button className="h-12 rounded-xl bg-violet-600 px-5 font-semibold text-white">Derse Yaz</button>
                    <p className="w-full text-xs text-slate-500">Her ders paketten 1 ders düşer. Sonraki haftalarda saat açık değilse otomatik açılır, doluysa atlanır.</p>
                  </form>
                  <form action={removeSlot.bind(null, sel.id)}>{back}<button className="h-12 rounded-xl bg-white px-4 text-sm font-semibold text-slate-600 ring-1 ring-slate-300">Boş saati sil</button></form>
                </div>
              )}
              {!past && sel.status === "REQUESTED" && (
                <div className="flex gap-2">
                  <form action={approveRequest.bind(null, sel.id)}>{back}<button className="h-12 rounded-xl bg-emerald-600 px-6 font-semibold text-white">Onayla</button></form>
                  <form action={rejectRequest.bind(null, sel.id)}>{back}<button className="h-12 rounded-xl bg-white px-6 font-semibold ring-1 ring-slate-300">Reddet</button></form>
                </div>
              )}
              {past && sel.status === "CONFIRMED" && sel.memberId && !sel.completedAt && (
                <form action={completeLesson.bind(null, sel.id)}>
                  {back}
                  <SubmitButton pendingText="Kaydediliyor…" className="h-14 w-full rounded-2xl bg-emerald-600 text-lg font-bold text-white">✓ Ders Tamamlandı</SubmitButton>
                </form>
              )}
              {sel.status === "CONFIRMED" && sel.memberId && sel.completedAt && (
                <form action={saveLessonNote.bind(null, sel.id)} className="space-y-2 rounded-2xl bg-violet-50 p-3">
                  {back}
                  <p className="text-xs font-semibold text-emerald-700">✓ Ders tamamlandı · {fmtDay(sel.completedAt)}</p>
                  <label className="flex items-center justify-between text-sm font-semibold text-violet-900">
                    <span>📝 Ders Hakkında <span className="font-normal text-violet-700">(veliye gider)</span></span>
                    {s("ok") === "not" && <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-xs text-white">✓ Veliye gönderildi</span>}
                  </label>
                  <textarea name="lessonNote" defaultValue={sel.lessonNote ?? ""} rows={3} maxLength={2000} autoFocus={s("ok") === "tamam"}
                    placeholder="Bugün neler çalıştık, nelere dikkat etmeli, bir sonraki derse kadar ne yapmalı…" className="input min-h-24 w-full py-2" />
                  {s("hata") === "not" && <p className="text-sm font-medium text-red-700">Not kaydedilemedi. Sayfayı yenileyip tekrar deneyin.</p>}
                  <SubmitButton pendingText="Kaydediliyor…" className="h-12 w-full rounded-xl bg-violet-600 font-semibold text-white">Notu Kaydet ve Veliye Gönder</SubmitButton>
                </form>
              )}
              {sel.status === "CONFIRMED" && !sel.completedAt && (canCancelLesson(user.role, sel.startsAt, now) ? (
                <form action={cancelLesson.bind(null, sel.id)}>{back}<button className="h-12 rounded-xl bg-white px-5 font-semibold text-red-700 ring-1 ring-red-300">Dersi iptal et (ders pakete geri döner)</button></form>
              ) : !past && (
                <p className="text-sm text-slate-500">Derse {TRAINER_CANCEL_HOURS} saatten az kaldığı için antrenör iptal edemez. İptal gerekiyorsa yöneticiye haber verin.</p>
              ))}
            </div>
          );
        })()}

        <div className="rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
          <div className="flex flex-wrap items-center gap-2 rounded-t-2xl border-b border-slate-200 px-3 py-2">
            <Link href={q({ hafta: ymd(today), slot: "" })} className="rounded-full px-4 py-2 text-sm font-semibold ring-1 ring-slate-300 hover:bg-slate-50">Bugün</Link>
            <Link href={q({ hafta: ymd(monthView ? prevMonth : new Date(weekStart.getTime() - span * DAY_MS)), slot: "" })} aria-label="Önceki"
              className="flex h-10 w-10 items-center justify-center rounded-full text-2xl text-slate-600 hover:bg-slate-100">‹</Link>
            <Link href={q({ hafta: ymd(monthView ? nextMonth : new Date(weekStart.getTime() + span * DAY_MS)), slot: "" })} aria-label="Sonraki"
              className="flex h-10 w-10 items-center justify-center rounded-full text-2xl text-slate-600 hover:bg-slate-100">›</Link>
            <b className="flex-1 whitespace-nowrap text-base text-slate-800 sm:text-lg">{monthTitle}</b>
            <div className="flex rounded-full bg-slate-100 p-1">
              {([["gun", "Gün"], ["3gun", "3 Gün"], ["hafta", "Hafta"], ["ay", "Ay"]] as const).map(([k, l]) => (
                <Link key={k} href={q({ gorunum: k, slot: "" })}
                  className={`rounded-full px-3 py-1.5 text-sm font-semibold ${view === k ? "bg-white text-violet-700 shadow-sm" : "text-slate-600"}`}>{l}</Link>
              ))}
            </div>
          </div>
          {monthView ? (
            <MonthCalendar
              days={days.map((d) => ({ ymd: ymd(d), num: d.getUTCDate() }))}
              month={monthStart.getUTCMonth()}
              slots={slots}
              todayYmd={ymd(today)}
              href={(id) => q({ slot: id })}
              dayHref={(d) => q({ gorunum: "gun", hafta: d, slot: "" })}
              selected={sel?.id}
              showCoach={showCoach}
            />
          ) : (
          <WeekCalendar
            days={days.map((d) => ({ ymd: ymd(d), wd: DAYS[(d.getUTCDay() + 6) % 7].short, num: d.getUTCDate() }))}
            slots={slots}
            todayYmd={ymd(today)}
            nowMin={trMinutes(now)}
            href={(id) => q({ slot: id })}
            selected={sel?.id}
            showCoach={showCoach}
            rowPx={view === "hafta" ? 34 : 44}
          />
          )}
          <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-b-2xl border-t border-slate-200 px-3 py-2 text-xs text-slate-600">
            <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm outline-1 outline-dashed outline-slate-400" />Boş saat</span>
            <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm" style={{ background: "repeating-linear-gradient(45deg,#fef3c7,#fef3c7 3px,#fbbf24 3px,#fbbf24 6px)" }} />Onay bekliyor</span>
            <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm bg-violet-600" />Onaylı ders</span>
            <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm" style={{ background: "#047857" }} />Ders yapıldı</span>
            <span className="text-slate-400">Bir derse dokunun, işlemler açılır.</span>
          </div>
        </div>
      </section>

      {isStaff && coaches.length > 0 && (
        <form action={addPastLesson} className="card space-y-4 border-2 border-emerald-300">
          <div>
            <h2 className="text-lg font-semibold">🕘 Geçmişe Ders Ekle</h2>
            <p className="text-sm text-slate-500">Takvime girilmeden yapılmış bir dersi sonradan yazın. Ders &quot;yapıldı&quot; işaretlenir, paketten 1 ders düşer; hocaya not yazması için düşer, not veliye gider.</p>
          </div>
          {back}
          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="label">Hoca *</label>
              <select name="coachId" required defaultValue={coachFilter} className="input h-12">
                <option value="">Seçin</option>
                {coaches.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Sporcu * (paketi olanlar)</label>
              <select name="memberId" required className="input h-12">
                <option value="">Seçin</option>
                {assignable.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.left} ders)</option>)}
              </select>
            </div>
            <div><label className="label">Tarih *</label><input type="date" name="date" required max={ymd(today)} defaultValue={ymd(today)} className="input h-12" /></div>
            <div>
              <label className="label">Saat *</label>
              <select name="time" required defaultValue="17:00" className="input h-12">
                {TIMES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          </div>
          <SubmitButton pendingText="Ekleniyor…" className="h-12 w-full rounded-xl bg-emerald-600 font-semibold text-white">Geçmiş Dersi Ekle (yapıldı)</SubmitButton>
        </form>
      )}

      {coaches.length > 0 && (
        <form id="bos-saat" action={openSlots} className="card scroll-mt-20 space-y-4">
          <h2 className="text-lg font-semibold">Boş Saat Aç</h2>
          {back}
          <div className="grid gap-3 sm:grid-cols-5">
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
              <label className="label">Başlangıç</label>
              <select name="start" defaultValue="16:00" className="input h-12">{TIMES.slice(0, -1).map((t) => <option key={t}>{t}</option>)}</select>
            </div>
            <div>
              <label className="label">Bitiş</label>
              <select name="end" defaultValue="18:00" className="input h-12">{TIMES.slice(1).map((t) => <option key={t}>{t}</option>)}</select>
            </div>
            <div>
              <label className="label">Tekrar</label>
              <select name="weeks" defaultValue="1" className="input h-12">
                <option value="1">Sadece bu gün</option><option value="4">4 hafta her hafta</option><option value="8">8 hafta her hafta</option><option value="12">12 hafta her hafta</option>
              </select>
            </div>
          </div>
          <p className="text-sm text-slate-500">Seçilen aralık 30&apos;ar dakikalık derslere bölünür. Örnek: 16:00–18:00 → 4 ders (16:00, 16:30, 17:00, 17:30).</p>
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
