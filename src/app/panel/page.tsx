import Link from "next/link";
import { db } from "@/lib/db";
import { PANEL_ROLES, requireUser, trainerScope } from "@/lib/auth";
import { TrainerHome } from "./trainer-home";
import { fromKurus, overdueCutoff, periodOf, startOfDayUTC, sumKurus, toKurus } from "@/lib/billing";
import { fmtDate, money } from "@/components/format";
import { ActionTile, Icons } from "@/components/action-tile";

export default async function Dashboard() {
  const user = await requireUser(PANEL_ROLES);
  const scope = await trainerScope(user);
  if (scope) return <TrainerHome user={user} scope={scope} />;
  const today = startOfDayUTC(new Date());
  const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  const monthEnd = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0));

  const [activeMembers, open, overdue, collected, recent, lessonRequests, notes] = await Promise.all([
    db.member.count({ where: { clubId: user.clubId, status: "ACTIVE" } }),
    db.invoice.findMany({ where: { clubId: user.clubId, status: "OPEN", dueDate: { lte: monthEnd } }, select: { amount: true, paidPart: true } }),
    db.invoice.findMany({
      where: { clubId: user.clubId, status: "OPEN", dueDate: { lt: overdueCutoff(today) } },
      include: { member: true },
      orderBy: { dueDate: "asc" },
    }),
    db.payment.findMany({
      where: { clubId: user.clubId, status: "SUCCEEDED", completedAt: { gte: monthStart } },
      select: { amount: true },
    }),
    db.payment.findMany({
      where: { clubId: user.clubId, status: "SUCCEEDED" },
      include: { invoices: { include: { member: true } }, paidBy: true },
      orderBy: { completedAt: "desc" },
      take: 8,
    }),
    db.coachSlot.count({ where: { status: "REQUESTED", startsAt: { gt: new Date() }, coach: { clubId: user.clubId } } }),
    db.notification.findMany({ where: { clubId: user.clubId, readAt: null }, orderBy: { createdAt: "desc" } }),
  ]);

  const rest = (l: { amount: Parameters<typeof toKurus>[0]; paidPart: Parameters<typeof toKurus>[0] }[]) => l.reduce((t, o) => t + toKurus(o.amount) - toKurus(o.paidPart), 0);
  const openTotal = money(fromKurus(rest(open)));
  const overdueTotal = money(fromKurus(rest(overdue)));
  const collectedTotal = money(fromKurus(sumKurus(collected.map((c) => c.amount))));

  return (
    <div className="space-y-8">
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
          {activeMembers} aktif üye · Bu ay tahsilat ({periodOf(today)}): <b className="text-white">{collectedTotal}</b>
        </p>
      </div>

      <form action="/panel/uyeler" className="flex gap-2">
        <input
          name="q"
          className="input h-14 flex-1 rounded-2xl px-5 text-base"
          placeholder="Sporcu veya veli adı yaz, bul…"
          aria-label="Sporcu veya veli ara"
        />
        <button className="btn-primary h-14 rounded-2xl px-6 text-base">{Icons.search}<span className="hidden sm:inline">Bul</span></button>
      </form>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <ActionTile href="/panel/tahsilat" color="green" icon={Icons.cash}
          title="Tahsilat Gir" hint="Bankadan / elden gelen ödemeyi işle" badge={`${open.length} açık`} />
        <ActionTile href="/panel/aidatlar?durum=gecikmis" color="red" icon={Icons.alert}
          title="Gecikenler" hint={overdue.length ? `Toplam ${overdueTotal}` : "Gecikmiş borç yok"} badge={String(overdue.length)} />
        <ActionTile href="/panel/aidatlar#aidat-olustur" color="blue" icon={Icons.calendar}
          title="Toplu Aidat / Harcırah" hint="Herkese, şubeye, gruba ya da seçilenlere" />
        <ActionTile href="/panel/borc-ekle" color="amber" icon={Icons.plus}
          title="Borç Ekle" hint="Tek sporcuya: kıyafet, ekipman, özel ders, geçmiş borç" />
        <ActionTile href="/panel/yoklama" color="green" icon={Icons.check}
          title="Yoklama Al" hint="Grubu seç, gelenlere dokun" />
        <ActionTile href="/panel/takvim" color="blue" icon={Icons.calendar}
          title="Takvim" hint="Müsabaka, antrenman, tatil ekle" />
        <ActionTile href="/panel/musabakalar" color="amber" icon={Icons.users}
          title="Gidilecek Müsabakalar" hint="Velilerin katılıyorum dediği müsabakalar" />
        <ActionTile href="/panel/gruplar" color="teal" icon={Icons.calendar}
          title="Ders Programı" hint="Grupların haftalık antrenman saatleri" />
        <ActionTile href="/panel/ozel-ders" color="violet" icon={Icons.lesson}
          title="Özel Dersler" hint={lessonRequests ? "Onay bekleyen ders talepleri var" : "Takvim, talepler, paket aç"}
          badge={lessonRequests ? `${lessonRequests} talep` : undefined} />
        <ActionTile href="/panel/hocalar" color="violet" icon={Icons.users}
          title="Hocalar" hint="Hoca ekle, antrenör girişi aç" />
        <ActionTile href="/panel/fiyatlar" color="teal" icon={Icons.tag}
          title="Fiyat Listesi" hint="Market ve kalem fiyatları" />
        <ActionTile href="/panel/stok" color="slate" icon={Icons.shirt}
          title="Stok" hint="Depolara göre kıyafet ve ekipman adetleri" />
        <ActionTile href="/panel/uyeler#yeni-uye" color="violet" icon={Icons.userPlus}
          title="Yeni Üye Ekle" hint="Sporcu kaydı aç" />
        <ActionTile href="/panel/uyeler" color="teal" icon={Icons.users}
          title="Üye Listesi" hint="Tüm sporcular ve veliler" badge={`${activeMembers}`} />
        <ActionTile href="/panel/uyeler?veli=sifre" color="amber" icon={Icons.key}
          title="Veli Şifresi Ver" hint="Sporcuyu seç, giriş şifresi oluştur" />
        <ActionTile href="/panel/aidatlar?durum=odendi" color="slate" icon={Icons.check}
          title="Ödenenler" hint={`Bu ay ${collectedTotal}`} />
        {user.role === "ADMIN" && (
          <ActionTile href="/panel/kullanicilar" color="violet" icon={Icons.key}
            title="Kullanıcılar" hint="Yönetici ekle, şifre ver" />
        )}
        {user.role === "ADMIN" && (
          <ActionTile href="/panel/aktar" color="slate" icon={Icons.upload}
            title="Veri Aktarımı" hint="ClubON dosyasını yükle" />
        )}
      </div>

      <p className="text-sm text-slate-500">Bu ay dahil açık borç: <b className="text-slate-800">{openTotal}</b></p>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Gecikmiş ödemeler</h2>
            <Link href="/panel/aidatlar?durum=gecikmis" className="text-sm text-brand-600">Tümü</Link>
          </div>
          {overdue.length === 0 ? (
            <p className="text-sm text-slate-500">Gecikmiş ödeme yok.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {overdue.slice(0, 8).map((i) => (
                <li key={i.id} className="flex items-center justify-between py-2 text-sm">
                  <Link href={`/panel/uyeler/${i.memberId}`} className="hover:text-brand-600">
                    {i.member.firstName} {i.member.lastName}
                    <span className="block text-xs text-slate-500">{i.description ?? i.type} · son gün {fmtDate(i.dueDate)}</span>
                  </Link>
                  <span className="font-medium">{money(i.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <h2 className="mb-3 font-semibold">Son ödemeler</h2>
          {recent.length === 0 ? (
            <p className="text-sm text-slate-500">Henüz ödeme yok.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recent.map((p) => (
                <li key={p.id} className="flex items-center justify-between py-2 text-sm">
                  <span>
                    {[...new Set(p.invoices.map((i) => `${i.member.firstName} ${i.member.lastName}`))].join(", ") || "-"}
                    <span className="block text-xs text-slate-500">
                      {fmtDate(p.completedAt)} · {p.method === "CARD" ? "Kart (online)" : p.method === "CASH" ? "Nakit" : "Havale"}
                    </span>
                  </span>
                  <span className="font-medium text-emerald-700">{money(p.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
