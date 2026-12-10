import Link from "next/link";
import { homeFor, PANEL_ROLES, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { LogoutButton } from "@/components/logout-button";
import { BackForward } from "@/app/veli/header-nav";
import { TrainerBottomNav } from "./trainer-nav";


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
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-white/10 bg-blue-950/90 text-white shadow-lg backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5 sm:gap-5">
          <BackForward bright />
          <Link href={homeFor(user.role)} className="flex items-center gap-3 text-xl font-bold tracking-wide">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="" className="h-14 w-14 drop-shadow" />
            <span className="hidden sm:inline">{user.club.name}</span>
          </Link>
          <Link href="/panel" className="hidden items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-sm font-semibold ring-1 ring-white/20 hover:bg-white/20 sm:flex">🏠 Ana Sayfa</Link>
          <Link href="/panel/bildirimler" aria-label="Bildirimler"
            className={`relative ml-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xl ${unread ? "bg-amber-400 motion-safe:animate-pulse" : "bg-white/10 hover:bg-white/20"}`}>
            🔔
            {unread > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-red-600 px-1.5 text-xs font-bold text-white">{unread}</span>}
          </Link>
          <Link href="/panel/hesabim" className="hidden rounded-full px-3 py-1.5 text-sm text-white/85 hover:bg-white/10 sm:inline">👤 {user.name}</Link>
          <div><LogoutButton className="!text-white/80 hover:!text-white" /></div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
