import { WHATSAPP_LABEL, WHATSAPP_NUMBER } from "./whatsapp-button";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ActionTile, Icons } from "@/components/action-tile";
import { MemberAvatar } from "@/components/member-avatar";
import { remaining } from "@/lib/lessons";
import { isOverdue, toKurus } from "@/lib/billing";

export const metadata: Metadata = { title: "Veli Portalı" };

const tl = (k: number) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 0 }).format(k / 100);

export default async function ParentHome() {
  const user = await requireUser(["PARENT"]);
  const now = new Date();
  const monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0));
  const children = await db.member.findMany({
    where: { status: "ACTIVE", guardians: { some: { userId: user.id } } },
    include: {
      branch: true,
      group: true,
      invoices: { where: { status: "OPEN", dueDate: { lte: monthEnd } }, select: { id: true, status: true, dueDate: true, amount: true, paidPart: true } },
      lessonPackages: { include: { uses: { select: { id: true } } } },
    },
    orderBy: { firstName: "asc" },
  });
  const invoices = children.flatMap((c) => c.invoices);
  const overdue = invoices.filter((i) => isOverdue(i, now));
  const overdueSum = overdue.reduce((t, i) => t + toKurus(i.amount) - toKurus(i.paidPart), 0);
  const unreadNotes = await db.coachSlot.count({ where: { memberId: { in: children.map((c) => c.id) }, lessonNote: { not: null }, noteReadAt: null } });
  const lessonsLeft = children.reduce((n, c) => n + c.lessonPackages.reduce((m, p) => m + remaining(p), 0), 0);
  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <h1 className="text-2xl font-bold">Merhaba {user.name.split(" ")[0]}</h1>
        {children.map((c) => (
          <div key={c.id} className="card flex items-center gap-3 !p-3">
            <MemberAvatar member={c} size={56} branch={c.branch.name} />
            <div>
              <p className="text-lg font-bold leading-tight">{c.firstName} {c.lastName}</p>
              <p className="text-sm text-slate-600">{c.group?.name ?? c.branch.name}</p>
            </div>
          </div>
        ))}
      </div>
      {overdue.length > 0 && (
        <a href="/veli/bakiye" className="flex items-center gap-3 rounded-2xl border-2 border-red-500 bg-red-50 p-4 text-red-900">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-600 text-2xl font-black text-white">!</span>
          <span className="flex-1"><b className="block">Geciken ödeme: {tl(overdueSum)}</b><span className="text-sm">Bakiye durumunu görmek için dokunun</span></span>
        </a>
      )}
      {unreadNotes > 0 && (
        <a href="/veli/dersler" className="flex items-center gap-3 rounded-2xl border-2 border-violet-500 bg-violet-50 p-4 text-violet-900">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-violet-600 text-xl text-white">📝</span>
          <span className="flex-1"><b className="block">Hocadan {unreadNotes > 1 ? `${unreadNotes} yeni ders notu` : "yeni ders notu"} var</b><span className="text-sm">Okumak için dokunun</span></span>
        </a>
      )}
      <div className="grid grid-cols-3 gap-2">
        <ActionTile compact href="/veli/profil" title="Profil" hint="Sporcu ve hesap bilgileri" color="slate" icon={Icons.user} />
        <ActionTile compact href="/veli/bakiye" title="Bakiye Durumu" hint={overdue.length ? "Geciken ödeme var!" : invoices.length ? "Bu ay ödenecekler" : "Borcunuz yok"}
          badge={overdue.length ? `! ${tl(overdueSum)}` : undefined} color={overdue.length ? "red" : "blue"} icon={overdue.length ? Icons.alert : Icons.cash} />
        <ActionTile compact href="/veli/program" title="Ders Programı" hint="Haftalık antrenmanlar" color="teal" icon={Icons.calendar} />
        <ActionTile compact href="/veli/dersler" title="Özel Dersler" hint={unreadNotes ? "Yeni ders notu var!" : "Ders talep et, kalan dersler"} badge={unreadNotes ? `📝 ${unreadNotes}` : lessonsLeft ? `${lessonsLeft} ders` : undefined} color="violet" icon={Icons.lesson} />
        <ActionTile compact href="/veli/takvim" title="Takvim" hint="Müsabakalar, katılıyorum" color="amber" icon={Icons.calendar} />
        <ActionTile compact href="/veli/market" title="Fiyat Listesi" hint="Kıyafet, ekipman, sipariş" color="teal" icon={Icons.cart} />
        <ActionTile compact href="/veli/odemeler" title="Ödeme Yap" hint="Kartla öde" badge={invoices.length ? String(invoices.length) : undefined} color="green" icon={Icons.cash} />
        <ActionTile compact href="https://veri.balestra.com.tr" title="Eskrim Data" hint="Sonuçlar ve istatistikler" color="red" icon={Icons.chart} />
        <ActionTile compact href={`https://wa.me/${WHATSAPP_NUMBER}`} title="WhatsApp" hint={`Kulübe yazın · ${WHATSAPP_LABEL}`} color="darkgreen" icon={Icons.chat} />
      </div>
    </div>
  );
}
