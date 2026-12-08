import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser, STAFF_ROLES } from "@/lib/auth";
import { dayKey, fmtDay, fmtTime, hoursAgo } from "@/lib/events";
import { todayTR } from "@/lib/profile";
import { addCoachSlots, deleteCoachSlot, releaseCoachSlot, setCoachActive } from "../../actions";

export const metadata: Metadata = { title: "Hoca" };

const HOURS = Array.from({ length: 15 }, (_, i) => `${String(i + 8).padStart(2, "0")}:00`);

export default async function CoachPage({ params, searchParams }: PageProps<"/panel/hocalar/[id]">) {
  const user = await requireUser(STAFF_ROLES);
  const { id } = await params;
  const sp = await searchParams;
  const coach = await db.coach.findFirst({
    where: { id, clubId: user.clubId },
    include: {
      branch: true,
      slots: { where: { startsAt: { gte: hoursAgo(2) } }, include: { member: true }, orderBy: { startsAt: "asc" }, take: 300 },
    },
  });
  if (!coach) notFound();
  const days = new Map<string, typeof coach.slots>();
  for (const s of coach.slots) days.set(dayKey(s.startsAt), [...(days.get(dayKey(s.startsAt)) ?? []), s]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/panel/hocalar" className="text-sm text-brand-700">‹ Hocalar</Link>
          <h1 className="text-2xl font-bold">{coach.name}</h1>
          <p className="text-slate-500">{coach.branch?.name ?? "Tüm şubeler"}{coach.phone && ` · ${coach.phone}`}</p>
        </div>
        <form action={setCoachActive.bind(null, coach.id, !coach.active)}>
          <button className="btn-secondary h-12 rounded-xl">{coach.active ? "Pasife al" : "Aktif yap"}</button>
        </form>
      </div>

      {sp.eklendi && <p className="rounded-xl bg-emerald-50 p-4 font-medium text-emerald-800">✓ {String(sp.eklendi)} boş saat açıldı.</p>}
      {sp.hata && <p className="rounded-xl bg-red-50 p-4 font-medium text-red-700">Tarih ve en az bir saat seçin.</p>}

      <form action={addCoachSlots} className="card space-y-4">
        <h2 className="text-lg font-semibold">Boş Saat Aç</h2>
        <input type="hidden" name="coachId" value={coach.id} />
        <div className="grid gap-3 sm:grid-cols-3">
          <div><label className="label">Gün *</label><input type="date" name="date" required defaultValue={todayTR().toISOString().slice(0, 10)} className="input h-12" /></div>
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

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Yaklaşan saatler</h2>
        {coach.slots.length === 0 && <p className="card text-slate-500">Açık saat yok.</p>}
        {[...days.entries()].map(([k, list]) => (
          <div key={k}>
            <h3 className="mb-2 font-semibold capitalize text-slate-600">{fmtDay(list[0].startsAt)}</h3>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((s) => (
                <div key={s.id} className={`flex items-center gap-3 rounded-xl border p-3 ${s.member ? "border-violet-300 bg-violet-50" : "border-slate-200 bg-white"}`}>
                  <b className="text-lg">{fmtTime(s.startsAt) || "00:00"}</b>
                  <span className="flex-1 text-sm">{s.member ? `${s.member.firstName} ${s.member.lastName}` : <span className="text-emerald-700">Boş</span>} · {s.durationMin} dk</span>
                  {s.member ? (
                    <form action={releaseCoachSlot.bind(null, s.id)}><button className="text-xs text-slate-500 hover:text-accent-500">Boşalt</button></form>
                  ) : (
                    <form action={deleteCoachSlot.bind(null, s.id)}><button className="text-xs text-slate-400 hover:text-accent-500">Sil</button></form>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
