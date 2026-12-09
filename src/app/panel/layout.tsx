import Link from "next/link";
import { requireUser, STAFF_ROLES } from "@/lib/auth";
import { LogoutButton } from "@/components/logout-button";

const nav = [
  { href: "/panel", label: "Ana Sayfa" },
  { href: "/panel/uyeler", label: "Üyeler" },
  { href: "/panel/aidatlar", label: "Aidat ve Ödemeler" },
  { href: "/panel/tahsilat", label: "Tahsilat" },
  { href: "/panel/yoklama", label: "Yoklama" },
  { href: "/panel/takvim", label: "Takvim" },
  { href: "/panel/gruplar", label: "Ders Programı" },
  { href: "/panel/hocalar", label: "Hocalar" },
  { href: "/panel/fiyatlar", label: "Fiyat Listesi" },
  { href: "/panel/aktar", label: "Veri aktarımı" },
] as const;

export default async function PanelLayout({ children }: LayoutProps<"/panel">) {
  const user = await requireUser(STAFF_ROLES);
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
          <Link href="/panel" className="flex items-center gap-2 font-bold text-brand-600">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="" className="h-7 w-7" />
            {user.club.name}
          </Link>
          <nav className="hidden flex-1 gap-2 overflow-x-auto text-sm sm:flex">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} className="whitespace-nowrap rounded-full border border-slate-200 bg-slate-50 px-4 py-2 font-medium text-slate-700 hover:border-brand-600 hover:bg-brand-50 hover:text-brand-600">
                {n.label}
              </Link>
            ))}
          </nav>
          <span className="ml-auto hidden text-sm text-slate-500 sm:inline">{user.name}</span>
          <div className="ml-auto sm:ml-0"><LogoutButton /></div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
