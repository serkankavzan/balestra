import Link from "next/link";
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth";
import { hoursAgo } from "@/lib/events";
import { ActionTile, Icons } from "@/components/action-tile";
import { CoachAvatar } from "@/components/coach-avatar";

const tf = new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit" });

/** Antrenörün ana ekranı: büyük butonlar, bugünkü dersler. */
export async function TrainerHome({ user, scope }: { user: CurrentUser; scope: { coachId: string; branchId: string | null } }) {
  const now = new Date();
  const ist = new Date(now.toLocaleString("en-US", { timeZone: "Europe/Istanbul" }));
  const offset = ist.getTime() - now.getTime();
  const dayStart = new Date(Date.UTC(ist.getFullYear(), ist.getMonth(), ist.getDate()) - offset);
  const dayEnd = new Date(dayStart.getTime() + 86400000);
  const memberWhere = { status: "ACTIVE" as const, ...(scope.branchId ? { branchId: scope.branchId } : {}) };

  const [coach, requests, today, competitions, members, toComplete] = await Promise.all([
    db.coach.findUnique({ where: { id: scope.coachId }, include: { branch: true } }),
    db.coachSlot.count({ where: { coachId: scope.coachId, status: "REQUESTED", startsAt: { gt: now } } }),
    db.coachSlot.findMany({
      where: { coachId: scope.coachId, status: { in: ["REQUESTED", "CONFIRMED"] }, startsAt: { gte: dayStart, lt: dayEnd } },
      include: { member: true },
      orderBy: { startsAt: "asc" },
    }),
    db.event.count({
      where: {
        clubId: user.clubId, kind: "MUSABAKA",
        OR: [{ startsAt: { gte: hoursAgo(24) } }, { endDate: { gte: now } }],
        registrations: { some: { member: memberWhere } },
      },
    }),
    db.member.count({ where: { clubId: user.clubId, status: "ACTIVE", leftAt: null } }),
    db.coachSlot.count({ where: { coachId: scope.coachId, status: "CONFIRMED", OR: [{ completedAt: null }, { lessonNote: null }], memberId: { not: null }, startsAt: { lte: now, gte: new Date(now.getTime() - 60 * 86400000) } } }),
  ]);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        {coach && <CoachAvatar coach={coach} size={56} />}
        <div>
          <p className="text-sm text-slate-500">Hoş geldin, {user.name}{coach?.branch ? ` · ${coach.branch.name}` : ""}</p>
          <h1 className="text-xl font-bold">Ne yapmak istiyorsun?</h1>
        </div>
      </div>

      {today.length > 0 && (
        <div className="card space-y-2">
          <h2 className="font-semibold">Bugünkü özel derslerin</h2>
          <ul className="divide-y divide-slate-100">
            {today.map((s) => (
              <li key={s.id} className="flex items-center justify-between py-2">
                <span><b>{tf.format(s.startsAt)}</b> · {s.member ? `${s.member.firstName} ${s.member.lastName}` : "—"}</span>
                <span className={`text-xs font-semibold ${s.status === "REQUESTED" ? "text-amber-600" : "text-emerald-600"}`}>
                  {s.status === "REQUESTED" ? "Onay bekliyor" : "Onaylı"}
                </span>
              </li>
            ))}
          </ul>
          <Link href="/panel/ozel-ders?gorunum=gun" className="text-sm font-semibold text-brand-600">Takvimde aç →</Link>
        </div>
      )}

      <div className="grid grid-cols-3 gap-2">
        <ActionTile compact href="/panel/ozel-ders" color="violet" icon={Icons.lesson}
          title="Özel Dersler" hint={toComplete ? `${toComplete} ders "Tamamlandı" ve not bekliyor` : requests ? "Onay bekleyen ders talepleri var" : "Takvimim, talepler, boş saat aç"}
          badge={requests ? `${requests} talep` : toComplete ? `${toComplete} not` : undefined} />
        <ActionTile compact href="/panel/yoklama" color="green" icon={Icons.check}
          title="Yoklama Al" hint="Grubu seç, gelenlere dokun" />
        <ActionTile compact href="/panel/gruplar" color="teal" icon={Icons.calendar}
          title="Ders Programı" hint="Grupların haftalık antrenman saatleri" />
        <ActionTile compact href="/panel/takvim" color="blue" icon={Icons.calendar}
          title="Takvim" hint="FIE, TEF, Sabre Circuit, EFC ve derslerim" />
        <ActionTile compact href="/panel/uyeler" color="slate" icon={Icons.users}
          title="Sporcular" hint="Tüm sporcular, fotoğraf ve veli telefonları" badge={String(members)} />
        <ActionTile compact href="/panel/musabakalar" color="amber" icon={Icons.trip}
          title="Gidilecek Müsabakalar" hint="Katılacak sporcular ve veli telefonları" badge={competitions ? String(competitions) : undefined} />
        <ActionTile compact href="/panel/fiyatlar" color="red" icon={Icons.tag}
          title="Fiyat ve Stok" hint="Market fiyatları ve stokta kalan adet" />
        <ActionTile compact href="https://veri.balestra.com.tr" color="red" icon={Icons.chart}
          title="Eskrim Data" hint="Sonuçlar ve istatistikler" />
        <ActionTile compact href="/panel/hesabim" color="slate" icon={Icons.user}
          title="Hesabım" hint="Şifre, e-posta, telefon" />
      </div>
    </div>
  );
}
