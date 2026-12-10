import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser, STAFF_ROLES } from "@/lib/auth";
import { CoachAvatar } from "@/components/coach-avatar";
import { coachColor } from "@/lib/coach-color";

export const metadata: Metadata = { title: "Özel Ders Hocaları" };

export default async function CoachesPage() {
  const user = await requireUser(STAFF_ROLES);
  const now = new Date();
  const coaches = await db.coach.findMany({
      where: { clubId: user.clubId },
      include: {
        branch: true,
        user: { select: { id: true } },
        _count: { select: { slots: { where: { startsAt: { gte: now }, status: "OPEN" } } } },
        slots: { where: { startsAt: { gte: now }, status: { not: "OPEN" } }, select: { id: true } },
      },
      orderBy: [{ active: "desc" }, { name: "asc" }],
    });
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Özel Ders Hocaları</h1>
        <p className="text-slate-500">Hocaya dokunun: fotoğraf, renk ve giriş ayarları. Ders saatleri ve talepler <Link href="/panel/ozel-ders" className="font-medium text-brand-700">Özel Dersler</Link> sayfasında.</p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {coaches.map((c) => (
          <Link key={c.id} href={`/panel/hocalar/${c.id}`} style={{ background: c.active ? coachColor(c) : "#94a3b8" }} className="flex items-center gap-3 rounded-2xl p-4 text-white shadow-sm active:scale-[0.98]">
            <CoachAvatar coach={c} size={52} ring={false} />
            {/* Ad solda, şube aynı satırda en sağda; altında saat/ders bilgisi adla aynı hizada (Serkan 2026-12-10) */}
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-2">
                <b className="truncate text-lg leading-tight">{c.name}</b>
                <span className="shrink-0 rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold">{c.branch?.name ?? "Tüm şubeler"}</span>
              </span>
              <span className="mt-0.5 block text-sm text-white/85">
                {c._count.slots} boş saat · {c.slots.length} ders{c.user ? "" : " · ⚠ girişi yok"}{!c.active && " · pasif"}
              </span>
            </span>
          </Link>
        ))}
      </div>
      <p className="card text-sm text-slate-600">
        Yeni hoca <Link href="/panel/kullanicilar" className="font-semibold text-brand-700">Kullanıcılar › Antrenör</Link> ile hesap açılınca otomatik eklenir.
        Girişi olmayan hocalar özel ders takviminde ve veli ekranında görünmez; hocaya dokunup “Antrenör girişi aç” deyin.
      </p>
    </div>
  );
}
