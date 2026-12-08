import Link from "next/link";
import { requireUser, STAFF_ROLES } from "@/lib/auth";
import { LogoutButton } from "@/components/logout-button";

const nav = [
  { href: "/panel", label: "Ana Sayfa" },
  { href: "/panel/uyeler", label: "Üyeler" },
  { href: "/panel/aidatlar", label: "Aidat ve Ödemeler" },
  { href: "/panel/aktar", label: "Veri aktarımı" },
] as const;

export default async function PanelLayout({ children }: LayoutProps<"/panel">) {
  const user = await requireUser(STAFF_ROLES);
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
          <Link href="/panel" className="flex items-center gap-2 font-bold text-brand-600">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon.svg" alt="" className="h-7 w-7" />
            {user.club.name}
          </Link>
          <nav className="flex flex-1 gap-4 overflow-x-auto text-sm">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} className="whitespace-nowrap text-slate-600 hover:text-brand-600">
                {n.label}
              </Link>
            ))}
          </nav>
          <span className="hidden text-sm text-slate-500 sm:inline">{user.name}</span>
          <LogoutButton />
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
