import Link from "next/link";
import { db } from "@/lib/db";
import { dayKey, fmtDay, fmtTime } from "@/lib/events";
import { bookSlot, cancelBooking } from "../actions";
import { CoachAvatar } from "@/components/coach-avatar";
import { coachColor } from "@/lib/coach-color";
import { PARENT_CANCEL_HOURS } from "@/lib/private-lessons";

type Child = { id: string; firstName: string; branchId: string; left: number };

const STATUS: Record<string, [string, string]> = {
  REQUESTED: ["border-amber-400 bg-amber-50", "⏳ Onay bekliyor"],
  CONFIRMED: ["border-violet-300 bg-violet-50", "✓ Onaylandı"],
};

const MSG: Record<string, [string, string]> = {
  ayrildi: ["bg-emerald-50 text-emerald-800", "✓ Ders talebiniz gönderildi. Hoca onaylayınca paketinizden 1 ders düşer."],
  iptal: ["bg-emerald-50 text-emerald-800", "Ders iptal edildi."],
  paket: ["bg-amber-50 text-amber-900", "Pakette kullanılabilir ders kalmadı. Market’ten yeni paket alabilirsiniz."],
  dolu: ["bg-red-50 text-red-700", "Bu saat az önce doldu, başka bir saat seçin."],
  gec: ["bg-red-50 text-red-700", "Derse 12 saatten az kaldığı için iptal edilemez; ders yapılmış sayılır ve paketten düşer."],
};

export async function Booking({ clubId, kids, sp, now }: {
  clubId: string; kids: Child[]; sp: Record<string, string | string[] | undefined>; now: Date;
}) {
  const s = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const child = kids.find((c) => c.id === s("sporcu")) ?? kids[0];
  if (!child) return null;
  const msgKey = s("hata") || (s("ayrildi") ? "ayrildi" : s("iptal") ? "iptal" : "");
  const horizon = new Date(now.getTime() + 21 * 86_400_000);
  const [coaches, upcoming] = await Promise.all([
    db.coach.findMany({ where: { clubId, active: true, userId: { not: null }, OR: [{ branchId: null }, { branchId: child.branchId }] }, orderBy: { name: "asc" } }),
    db.coachSlot.findMany({ where: { memberId: child.id, startsAt: { gte: now } }, include: { coach: true }, orderBy: { startsAt: "asc" } }),
  ]);
  const usable = Math.max(0, child.left - upcoming.filter((u) => u.status === "REQUESTED").length);
  const coach = coaches.find((c) => c.id === s("hoca"));
  const free = coach
    ? await db.coachSlot.findMany({ where: { coachId: coach.id, status: "OPEN", memberId: null, startsAt: { gt: now, lt: horizon } }, orderBy: { startsAt: "asc" } })
    : [];
  const days = new Map<string, typeof free>();
  for (const f of free) days.set(dayKey(f.startsAt), [...(days.get(dayKey(f.startsAt)) ?? []), f]);
  const q = (extra: Record<string, string>) => "/veli/dersler?" + new URLSearchParams({ sporcu: child.id, ...extra }).toString();
  const lateLimit = new Date(now.getTime() + PARENT_CANCEL_HOURS * 3600_000);

  return (
    <section className="space-y-3">
      {msgKey && MSG[msgKey] && <p className={`rounded-xl p-3 text-sm font-medium ${MSG[msgKey][0]}`}>{MSG[msgKey][1]}</p>}
      <h2 className="text-lg font-semibold">Ders Talep Et</h2>
      {kids.length > 1 && (
        <div className="flex gap-2">
          {kids.map((k) => (
            <Link key={k.id} href={`/veli/dersler?sporcu=${k.id}`} className={`flex-1 rounded-xl py-2.5 text-center font-semibold ${k.id === child.id ? "bg-violet-600 text-white" : "bg-white ring-1 ring-slate-200"}`}>{k.firstName}</Link>
          ))}
        </div>
      )}
      {usable > 0 ? (
        <p className="text-sm text-slate-600">Talep edebileceğiniz ders: <b>{usable}</b></p>
      ) : (
        <p className="rounded-xl bg-amber-50 p-3 text-sm font-medium text-amber-900 ring-1 ring-amber-300">
          🔒 Özel ders paketinizde ders kalmadı, bu yüzden boş saatlere talep gönderemezsiniz. Paket için kulüple görüşün veya <Link href="/veli/market" className="font-semibold underline">Market’e bakın</Link>.
        </p>
      )}

      {upcoming.length > 0 && (
        <div className="space-y-2">
          {upcoming.map((u) => (
            <div key={u.id} className={`flex items-center gap-3 rounded-xl border-2 p-3 ${(STATUS[u.status] ?? STATUS.CONFIRMED)[0]}`}>
              <CoachAvatar coach={u.coach} size={44} />
              <div className="flex-1">
                <p className="font-semibold">{fmtDay(u.startsAt)} · {fmtTime(u.startsAt) || "00:00"}</p>
                <p className="text-sm text-slate-600">{u.coach.name} · {u.durationMin} dk</p>
                <p className="text-sm font-semibold">{(STATUS[u.status] ?? STATUS.CONFIRMED)[1]}</p>
                {u.status === "CONFIRMED" && u.startsAt <= lateLimit && <p className="text-xs text-slate-500">{PARENT_CANCEL_HOURS} saatten az kaldı, iptal edilemez; ders yapılmış sayılır.</p>}
                {u.lessonNote && <p className="mt-2 whitespace-pre-line rounded-lg bg-white p-2 text-sm text-slate-700 ring-1 ring-violet-200">📝 <b>Ders Hakkında:</b> {u.lessonNote}</p>}
              </div>
              {(u.status === "REQUESTED" || u.startsAt > lateLimit) && (
                <form action={cancelBooking.bind(null, u.id)}>
                  <button className="flex h-10 items-center gap-1 rounded-lg bg-white px-3 text-sm font-semibold text-red-700 ring-1 ring-red-200">✕ {u.status === "REQUESTED" ? "Vazgeç" : "İptal"}</button>
                </form>
              )}
            </div>
          ))}
        </div>
      )}

      {coaches.length === 0 ? (
        <p className="card text-sm text-slate-500">Henüz özel ders hocası eklenmedi.</p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {coaches.map((c) => (
            <Link key={c.id} href={q({ hoca: c.id })}
              style={coach?.id === c.id ? { background: coachColor(c), color: "white" } : { boxShadow: `inset 0 0 0 2px ${coachColor(c)}` }}
              className="flex flex-col items-center gap-2 rounded-2xl bg-white p-4 text-center font-semibold">
              <CoachAvatar coach={c} size={72} />
              {c.name}
            </Link>
          ))}
        </div>
      )}

      {coach && (
        <div className="card space-y-3">
          <div className="flex items-center gap-3"><CoachAvatar coach={coach} size={48} /><p className="font-semibold">{coach.name} – boş saatler (3 hafta, 30 dk)</p></div>
          {free.length === 0 && <p className="text-sm text-slate-500">Şu an boş saat yok.</p>}
          {[...days.entries()].map(([k, list]) => (
            <div key={k}>
              <p className="mb-1 text-sm font-semibold capitalize text-slate-600">{fmtDay(list[0].startsAt)}</p>
              <div className="grid grid-cols-4 gap-2">
                {list.map((f) => (
                  <form key={f.id} action={bookSlot.bind(null, f.id, child.id)}>
                    <button disabled={usable <= 0} className="h-12 w-full rounded-xl bg-emerald-600 text-base font-semibold text-white disabled:bg-slate-200 disabled:text-slate-400">
                      {fmtTime(f.startsAt) || "00:00"}
                    </button>
                  </form>
                ))}
              </div>
            </div>
          ))}
          {free.length > 0 && <p className="text-xs text-slate-500">Saate dokununca talep gönderilir, hoca onaylayınca paketten 1 ders düşer. Onaylı dersi en geç 12 saat önce iptal edebilirsiniz; daha geç iptal edilmeyen ders yapılmış sayılır.</p>}
        </div>
      )}
    </section>
  );
}
