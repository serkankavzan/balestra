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
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {coaches.map((c) => (
          <Link key={c.id} href={`/panel/hocalar/${c.id}`} style={{ background: c.active ? coachColor(c) : "#94a3b8" }} className="flex min-h-28 flex-col justify-between gap-2 rounded-2xl p-4 text-white shadow-sm active:scale-[0.98]">
            <span className="flex items-center gap-3"><CoachAvatar coach={c} size={52} ring={false} /><b className="text-lg leading-tight">{c.name}</b></span>
            <span className="text-sm text-white/85">
              {c.branch?.name ?? "Tüm şubeler"}<br />{c._count.slots} boş saat · {c.slots.length} ders{c.user ? "" : " · ⚠ girişi yok"}{!c.active && " · pasif"}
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
