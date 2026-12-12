import Link from "next/link";
import { db } from "@/lib/db";
import { PANEL_ROLES, requireUser, trainerScope } from "@/lib/auth";
import { TrainerHome } from "./trainer-home";
import { fromKurus, periodOf, startOfDayUTC, sumKurus, toKurus } from "@/lib/billing";
import { money } from "@/components/format";
import { ActionTile, Icons } from "@/components/action-tile";
import { MemberSearch } from "@/components/member-search";

export default async function Dashboard() {
  const user = await requireUser(PANEL_ROLES);
  const scope = await trainerScope(user);
  if (scope) return <TrainerHome user={user} scope={scope} />;
  const today = startOfDayUTC(new Date());
  const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  const monthEnd = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0));

  const searchMembers = (await db.member.findMany({
    where: { clubId: user.clubId },
    select: { id: true, firstName: true, lastName: true, photoVersion: true, status: true, branch: { select: { name: true } }, group: { select: { name: true } }, guardians: { select: { user: { select: { name: true } } } } },
  })).map((m) => ({ id: m.id, firstName: m.firstName, lastName: m.lastName, photoVersion: m.photoVersion, branch: m.branch.name, group: m.group?.name ?? null, guardians: m.guardians.map((g) => g.user.name), active: m.status === "ACTIVE" }));
  const [activeMembers, open, collected, lessonRequests, notes] = await Promise.all([
    db.member.count({ where: { clubId: user.clubId, status: "ACTIVE" } }),
    db.invoice.findMany({ where: { clubId: user.clubId, status: "OPEN", dueDate: { lte: monthEnd } }, select: { amount: true, paidPart: true } }),
    db.payment.findMany({
      where: { clubId: user.clubId, status: "SUCCEEDED", completedAt: { gte: monthStart } },
      select: { amount: true },
    }),
    db.coachSlot.count({ where: { status: "REQUESTED", startsAt: { gt: new Date() }, coach: { clubId: user.clubId } } }),
    db.notification.findMany({ where: { clubId: user.clubId, readAt: null }, orderBy: { createdAt: "desc" } }),
  ]);

  const waPending = user.role === "ADMIN" ? await db.whatsappMessage.count({ where: { clubId: user.clubId, direction: "OUT", status: "BEKLIYOR" } }) : 0;
  const waUnread = user.role === "ADMIN" ? await db.whatsappMessage.count({ where: { clubId: user.clubId, direction: "IN", readAt: null } }) : 0;
  const pendingApprovals = await db.payment.count({ where: { clubId: user.clubId, status: "REVIEW" } })
    + await db.invoice.count({ where: { clubId: user.clubId, status: "PENDING", OR: [{ paymentId: null }, { payment: { status: { notIn: ["REVIEW"] } } }] } });
  const rest = (l: { amount: Parameters<typeof toKurus>[0]; paidPart: Parameters<typeof toKurus>[0] }[]) => l.reduce((t, o) => t + toKurus(o.amount) - toKurus(o.paidPart), 0);
  const openTotal = money(fromKurus(rest(open)));
  const collectedTotal = money(fromKurus(sumKurus(collected.map((c) => c.amount))));

  return (
    <div className="space-y-8">
      {pendingApprovals > 0 && (
        <Link href="/panel/onay" className="block rounded-2xl border-4 border-violet-400 bg-violet-50 p-4 shadow-lg">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-violet-600 text-2xl text-white">✅</span>
            <p className="min-w-0 flex-1 text-lg font-bold text-violet-900">Onayınızı bekleyen {pendingApprovals} veli işlemi var</p>
            <span className="rounded-xl bg-violet-600 px-4 py-2 font-semibold text-white">Gör ›</span>
          </div>
        </Link>
      )}
      {notes.length > 0 && (
        <Link href="/panel/bildirimler" className="block rounded-2xl border-4 border-amber-400 bg-amber-50 p-4 shadow-lg motion-safe:animate-pulse">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-amber-500 text-2xl text-white motion-safe:animate-bounce">🔔</span>
            <div className="min-w-0 flex-1">
              <p className="text-lg font-bold text-amber-900">Bildirim: {notes.length} yeni</p>
              <p className="truncate text-sm text-amber-900/80">{notes[0].title}{notes.length > 1 ? ` ve ${notes.length - 1} bildirim daha` : ""}</p>
            </div>
            <span className="rounded-xl bg-amber-500 px-4 py-2 font-semibold text-white">Oku ›</span>
          </div>
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">Hoş geldin, {user.name}</p>
          <h1 className="text-2xl font-bold">Ne yapmak istiyorsun?</h1>
        </div>
        <p className="text-sm text-slate-500">
          Sporcu sayımız: <b className="text-white">{activeMembers}</b> · Bu ay tahsilat ({periodOf(today)}): <b className="text-white">{collectedTotal}</b>
        </p>
      </div>

      <MemberSearch members={searchMembers} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <ActionTile href="/panel/tahsilat" color="green" icon={Icons.cash}
          title="Tahsilat Gir" hint="Bankadan / elden gelen ödemeyi işle" badge={`${open.length} açık`} />
        <ActionTile href="/panel/aidatlar#aidat-olustur" color="blue" icon={Icons.calendar}
          title="Toplu Aidat / Harcırah" hint="Herkese, şubeye, gruba ya da seçilenlere" />
        <ActionTile href="/panel/borc-ekle" color="red" icon={Icons.plus}
          title="Borç Ekle" hint="Tek sporcuya: kıyafet, ekipman, özel ders, geçmiş borç" />
        <ActionTile href="/panel/yoklama" color="lime" icon={Icons.check}
          title="Yoklama Al" hint="Grubu seç, gelenlere dokun" />
        <ActionTile href="/panel/takvim" color="sky" icon={Icons.calendar}
          title="Takvim" hint="Müsabaka, antrenman, tatil ekle" />
        <ActionTile href="/panel/musabakalar" color="amber" icon={Icons.users}
          title="Gidilecek Müsabakalar" hint="Velilerin katılıyorum dediği müsabakalar" />
        <ActionTile href="/panel/gruplar" color="teal" icon={Icons.calendar}
          title="Ders Programı" hint="Grupların haftalık antrenman saatleri" />
        <ActionTile href="/panel/ozel-ders" color="violet" icon={Icons.lesson}
          title="Özel Dersler" hint={lessonRequests ? "Onay bekleyen ders talepleri var" : "Takvim, talepler, paket aç"}
          badge={lessonRequests ? `${lessonRequests} talep` : undefined} />
        <ActionTile href="/panel/hocalar" color="indigo" icon={Icons.users}
          title="Hocalar" hint="Hoca ekle, antrenör girişi aç" />
        <ActionTile href="/panel/fiyatlar" color="cyan" icon={Icons.tag}
          title="Fiyat Listesi" hint="Market ve kalem fiyatları" />
        <ActionTile href="/panel/stok" color="stone" icon={Icons.shirt}
          title="Stok" hint="Depolara göre kıyafet ve ekipman adetleri" />
        <ActionTile href="/panel/belgeler" color="fuchsia" icon={Icons.tag}
          title="Veli Belgeleri" hint="Seyahat izin belgesi formu, istenen belgeler" />
        <ActionTile href="/panel/onay" color="violet" icon={Icons.check}
          title="Onay Bekleyenler" hint="Veli kart ödemeleri ve Market siparişleri" badge={pendingApprovals ? `${pendingApprovals}` : undefined} />
        <ActionTile href="/panel/cari" color="green" icon={Icons.cash}
          title="Cari Döküm" hint="Sporcu seç, borç/ödeme dökümü Excel" />
        <ActionTile href="/panel/kvkk" color="darkgreen" icon={Icons.key}
          title="KVKK Formları" hint="Velilerin onayladığı formlar" />
        <ActionTile href="/panel/uyeler" color="slate" icon={Icons.users}
          title="Sporcu Listesi" hint="Tüm sporcular ve veliler" badge={`${activeMembers}`} />
        {user.role === "ADMIN" && (
          <ActionTile href="/panel/faturalar" color="orange" icon={Icons.tag}
            title="Fatura Kes" hint="Borçları seç, Luca e-Arşiv Excel'i" />
        )}
        {user.role === "ADMIN" && (
          <ActionTile href="/panel/whatsapp" color="darkgreen" icon={Icons.chat}
            title="WhatsApp" hint="Veli sohbetleri, borç hatırlatma, ödeme bilgisi"
            badge={waUnread || waPending ? [waUnread && `${waUnread} yeni mesaj`, waPending && `${waPending} bekliyor`].filter(Boolean).join(" · ") : undefined} />
        )}
        {user.role === "ADMIN" && (
          <ActionTile href="/panel/kullanicilar" color="rose" icon={Icons.key}
            title="Kullanıcılar" hint="Yönetici ekle, şifre ver" />
        )}
      </div>

      <p className="text-sm text-slate-500">Bu ay dahil açık borç: <b className="text-slate-800">{openTotal}</b></p>

    </div>
  );
}
