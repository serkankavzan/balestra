import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ActionTile, Icons } from "@/components/action-tile";
import { fmtDay, fmtTime, kindOf } from "@/lib/events";
import { remaining } from "@/lib/lessons";

export const metadata: Metadata = { title: "Veli Portalı" };

export default async function ParentHome() {
  const user = await requireUser(["PARENT"]);
  const now = new Date();
  const monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0));
  const children = await db.member.findMany({
    where: { status: "ACTIVE", guardians: { some: { userId: user.id } } },
    include: {
      branch: true,
      group: true,
      invoices: { where: { status: "OPEN", dueDate: { lte: monthEnd } }, select: { id: true } },
      lessonPackages: { include: { uses: { select: { id: true } } } },
    },
    orderBy: { firstName: "asc" },
  });
  const openCount = children.reduce((n, c) => n + c.invoices.length, 0);
  const lessonsLeft = children.reduce((n, c) => n + c.lessonPackages.reduce((m, p) => m + remaining(p), 0), 0);
  const branchIds = [...new Set(children.map((c) => c.branchId))];
  const next = await db.event.findFirst({
    where: { clubId: user.clubId, startsAt: { gte: new Date(now.getTime() - 3 * 3600_000) }, OR: [{ branchId: null }, { branchId: { in: branchIds } }] },
    orderBy: { startsAt: "asc" },
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Merhaba {user.name.split(" ")[0]}</h1>
        <p className="text-sm text-slate-500">
          {children.map((c) => `${c.firstName} (${c.group?.name ?? c.branch.name})`).join(", ")}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <ActionTile href="/veli/odemeler" title="Ödeme Portalı" hint={openCount ? "Bekleyen ödemeler" : "Borcunuz yok"} badge={openCount ? String(openCount) : undefined} color="blue" icon={Icons.cash} />
        <ActionTile href="/veli/market" title="Market" hint="Kıyafet, ekipman, ders paketi" color="teal" icon={Icons.cart} />
        <ActionTile href="/veli/dersler" title="Özel Ders Takip" hint="Kalan dersler" badge={lessonsLeft ? `${lessonsLeft} ders` : undefined} color="violet" icon={Icons.lesson} />
        <ActionTile href="/veli/takvim" title="Takvim" hint="Antrenman ve müsabakalar" color="amber" icon={Icons.calendar} />
        <ActionTile href="/veli/profil" title="Profil" hint="Bilgilerim ve şifre" color="slate" icon={Icons.user} />
        <ActionTile href="https://veri.balestra.com.tr" title="Eskrim Data" hint="Sonuçlar ve istatistikler" color="red" icon={Icons.chart} />
      </div>
      {next && (
        <a href="/veli/takvim" className="card flex items-center gap-3">
          <span className={`h-10 w-2 rounded-full ${kindOf(next.kind).color}`} />
          <span className="flex-1">
            <span className="block text-xs text-slate-500">Sıradaki etkinlik</span>
            <b className="block">{next.title}</b>
            <span className="text-sm text-slate-600">{fmtDay(next.startsAt)} {fmtTime(next.startsAt)}</span>
          </span>
        </a>
      )}
    </div>
  );
}
