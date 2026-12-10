import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser, STAFF_ROLES } from "@/lib/auth";
import { setCoachActive } from "../../actions";
import { removeCoachPhoto, removeTrainerAccount, setCoachColor } from "../../ozel-ders/actions";
import { TrainerAccountForm } from "./account-form";
import { CoachPhotoUpload } from "./photo-upload";
import { CoachAvatar } from "@/components/coach-avatar";
import { COACH_COLORS, coachColor } from "@/lib/coach-color";

export const metadata: Metadata = { title: "Hoca" };

export default async function CoachPage({ params }: PageProps<"/panel/hocalar/[id]">) {
  const user = await requireUser(STAFF_ROLES);
  const { id } = await params;
  const now = new Date();
  const coach = await db.coach.findFirst({ where: { id, clubId: user.clubId }, include: { branch: true, user: true } });
  if (!coach) notFound();
  const [open, requested, confirmed] = await Promise.all(
    (["OPEN", "REQUESTED", "CONFIRMED"] as const).map((status) => db.coachSlot.count({ where: { coachId: coach.id, status, startsAt: { gte: now } } })),
  );

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/panel/hocalar" className="text-sm text-brand-700">‹ Hocalar</Link>
          <div className="mt-1 flex items-center gap-4">
            <CoachAvatar coach={coach} size={88} />
            <div>
              <h1 className="text-2xl font-bold">{coach.name}</h1>
              <p className="text-slate-500">{coach.branch?.name ?? "Tüm şubeler"}{coach.phone && ` · ${coach.phone}`}</p>
            </div>
          </div>
        </div>
        <form action={setCoachActive.bind(null, coach.id, !coach.active)}>
          <button className="btn-secondary h-12 rounded-xl">{coach.active ? "Pasife al" : "Aktif yap"}</button>
          {!coach.active && coach.userId && <p className="mt-1 text-xs font-medium text-red-700">Pasif: antrenör sisteme giremez.</p>}
        </form>
      </div>

      <Link href={`/panel/ozel-ders?hoca=${coach.id}`} style={{ background: coachColor(coach) }} className="flex min-h-24 items-center justify-between rounded-2xl p-5 text-white shadow-sm active:scale-[0.98]">
        <div>
          <b className="text-xl">Özel Ders Takvimi</b>
          <p className="text-sm text-white/85">{open} boş saat · {requested} onay bekleyen · {confirmed} onaylı ders</p>
        </div>
        <span className="text-3xl">›</span>
      </Link>

      <section className="card space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Profil Fotoğrafı ve Renk</h2>
          <p className="text-sm text-slate-500">Fotoğraf velilere, yöneticilere ve hocanın kendisine görünür. Renk, takvimde bu hocanın derslerini gösterir.</p>
        </div>
        <CoachPhotoUpload coachId={coach.id} hasPhoto={coach.photoVersion > 0} />
        {coach.photoVersion > 0 && (
          <form action={removeCoachPhoto.bind(null, coach.id)}><button className="text-sm text-slate-500 underline">Fotoğrafı kaldır</button></form>
        )}
        <div className="flex flex-wrap gap-2">
          {COACH_COLORS.map((c) => {
            const on = coachColor(coach) === c.hex;
            return (
              <form key={c.key} action={setCoachColor.bind(null, coach.id, c.key)}>
                <button title={c.label} aria-label={c.label} style={{ background: c.hex }}
                  className={`h-12 w-12 rounded-full text-lg font-bold text-white ${on ? "ring-4 ring-slate-900 ring-offset-2" : ""}`}>{on ? "✓" : ""}</button>
              </form>
            );
          })}
        </div>
      </section>

      <section className="card space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Antrenör Girişi</h2>
          <p className="text-sm text-slate-500">
            Hoca bu hesapla girince yalnızca kendi şubesini ({coach.branch?.name ?? "tüm şubeler"}) görür: Özel Dersler (kendi takvimi,
            talepleri onaylama), Yoklama, Ders Programı, Takvim, Üyeler ve Fiyat Listesi. Aidat, tahsilat ve borç bölümlerini göremez.
          </p>
        </div>
        <TrainerAccountForm coachId={coach.id} email={coach.user?.email ?? null} />
        {coach.user && (
          <form action={removeTrainerAccount.bind(null, coach.id)}>
            <button className="text-sm text-slate-500 underline hover:text-red-700">Girişi kapat</button>
          </form>
        )}
      </section>
    </div>
  );
}
