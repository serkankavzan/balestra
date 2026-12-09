import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser, STAFF_ROLES } from "@/lib/auth";
import { setCoachActive } from "../../actions";
import { removeTrainerAccount } from "../../ozel-ders/actions";
import { TrainerAccountForm } from "./account-form";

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
          <h1 className="text-2xl font-bold">{coach.name}</h1>
          <p className="text-slate-500">{coach.branch?.name ?? "Tüm şubeler"}{coach.phone && ` · ${coach.phone}`}</p>
        </div>
        <form action={setCoachActive.bind(null, coach.id, !coach.active)}>
          <button className="btn-secondary h-12 rounded-xl">{coach.active ? "Pasife al" : "Aktif yap"}</button>
        </form>
      </div>

      <Link href={`/panel/ozel-ders?hoca=${coach.id}`} className="flex min-h-24 items-center justify-between rounded-2xl bg-violet-600 p-5 text-white shadow-sm active:scale-[0.98]">
        <div>
          <b className="text-xl">Özel Ders Takvimi</b>
          <p className="text-sm text-white/85">{open} boş saat · {requested} onay bekleyen · {confirmed} onaylı ders</p>
        </div>
        <span className="text-3xl">›</span>
      </Link>

      <section className="card space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Antrenör Girişi</h2>
          <p className="text-sm text-slate-500">
            Hoca bu hesapla girince yalnızca <b>Özel Dersler</b> (kendi takvimi, talepleri onaylama) ve
            <b> Yoklama</b> ({coach.branch?.name ?? "tüm şubeler"}) sayfalarını görür.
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
