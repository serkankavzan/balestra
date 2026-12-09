import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient;

/** Tüm özel dersler 30 dakika. */
export const SLOT_MIN = 30;

/** Paketlerde kalan ders (onaylı/yapılmış dersler düşülmüş). */
export async function lessonsLeft(memberId: string, tx: Tx = db) {
  const packages = await tx.lessonPackage.findMany({ where: { memberId }, include: { _count: { select: { uses: true } } } });
  return packages.reduce((n, p) => n + Math.max(0, p.total - p._count.uses), 0);
}

/** Talep edilebilecek ders = kalan − onay bekleyen talepler. */
export async function lessonsRequestable(memberId: string, tx: Tx = db) {
  const [left, pending] = await Promise.all([
    lessonsLeft(memberId, tx),
    tx.coachSlot.count({ where: { memberId, status: "REQUESTED", startsAt: { gt: new Date() } } }),
  ]);
  return left - pending;
}

/** En eski, dersi kalan paketten 1 ders düşer. Paket yoksa null. */
export async function consumeLesson(tx: Tx, memberId: string, date: Date, note: string | null) {
  const packages = await tx.lessonPackage.findMany({
    where: { memberId },
    include: { _count: { select: { uses: true } } },
    orderBy: { createdAt: "asc" },
  });
  const pkg = packages.find((p) => p._count.uses < p.total);
  if (!pkg) return null;
  const ymd = date.toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });
  return tx.lessonUse.create({ data: { packageId: pkg.id, date: new Date(`${ymd}T00:00:00Z`), note } });
}

export const SLOT_STATUS = {
  OPEN: { label: "Boş", cls: "border-emerald-300 bg-emerald-50 text-emerald-800" },
  REQUESTED: { label: "Onay bekliyor", cls: "border-amber-400 bg-amber-50 text-amber-900" },
  CONFIRMED: { label: "Onaylı", cls: "border-violet-400 bg-violet-50 text-violet-900" },
} as const;

export const statusOf = (s: string) => SLOT_STATUS[s as keyof typeof SLOT_STATUS] ?? SLOT_STATUS.OPEN;
