import Link from "next/link";
import { homeFor, PANEL_ROLES, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { LogoutButton } from "@/components/logout-button";
import { BackForward } from "@/app/veli/header-nav";
import { TrainerBottomNav } from "./trainer-nav";

const nav = [
  { href: "/panel", label: "Ana Sayfa" },
  { href: "/panel/uyeler", label: "Üyeler" },
  { href: "/panel/aidatlar", label: "Aidat ve Ödemeler" },
  { href: "/panel/borc-ekle", label: "Borç Ekle" },
  { href: "/panel/tahsilat", label: "Tahsilat" },
  { href: "/panel/yoklama", label: "Yoklama" },
  { href: "/panel/ozel-ders", label: "Özel Dersler" },
  { href: "/panel/takvim", label: "Takvim" },
  { href: "/panel/musabakalar", label: "Gidilecek Müsabakalar" },
  { href: "/panel/gruplar", label: "Ders Programı" },
  { href: "/panel/hocalar", label: "Hocalar" },
  { href: "/panel/fiyatlar", label: "Fiyat Listesi" },
  { href: "/panel/stok", label: "Stok" },
  { href: "/panel/kullanicilar", label: "Kullanıcılar" },
  { href: "/panel/aktar", label: "Veri aktarımı" },
] as const;

export default async function PanelLayout({ children }: LayoutProps<"/panel">) {
  const user = await requireUser(PANEL_ROLES);
  if (user.role === "TRAINER") {
    // Antrenör: bilgisayarda da veli uygulaması gibi telefon görünümü (Serkan 2026-12-10)
    return (
      <div className="mx-auto min-h-screen max-w-lg pb-20">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-2 bg-brand-600 px-3 py-3 text-white">
          <BackForward />
          <Link href="/panel" className="flex min-w-0 flex-1 items-center gap-2 truncate font-bold">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="" className="h-8 w-8" />
            {user.club.name}
          </Link>
          <LogoutButton className="!text-white/80 hover:!text-white" />
        </header>
        <main className="p-4">{children}</main>
        <TrainerBottomNav />
      </div>
    );
  }
  const unread = await db.notification.count({ where: { clubId: user.clubId, readAt: null } });
  const links = user.role === "ADMIN" ? nav : nav.filter((n) => n.href !== "/panel/kullanicilar" && n.href !== "/panel/aktar");
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:gap-6">
          <BackForward light />
          <Link href={homeFor(user.role)} className="flex items-center gap-2 font-bold text-brand-600">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="" className="h-7 w-7" />
            {user.club.name}
          </Link>
          <nav className={`hidden flex-1 sm:flex gap-2 overflow-x-auto text-sm`}>
            {links.map((n) => (
              <Link key={n.href} href={n.href} className="whitespace-nowrap rounded-full border border-slate-200 bg-slate-50 px-4 py-2 font-medium text-slate-700 hover:border-brand-600 hover:bg-brand-50 hover:text-brand-600">
                {n.label}
              </Link>
            ))}
          </nav>
          <Link href="/panel/bildirimler" aria-label="Bildirimler"
            className={`relative ml-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xl ${unread ? "bg-amber-100 motion-safe:animate-pulse" : "hover:bg-slate-100"}`}>
            🔔
            {unread > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-red-600 px-1.5 text-xs font-bold text-white">{unread}</span>}
          </Link>
          <Link href="/panel/hesabim" className="hidden rounded-full px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100 sm:inline">👤 {user.name}</Link>
          <div><LogoutButton /></div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
