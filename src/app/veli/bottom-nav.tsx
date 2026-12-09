"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icons } from "@/components/action-tile";

const ITEMS = [
  { href: "/veli", label: "Ana Sayfa", icon: Icons.home },
  { href: "/veli/bakiye", label: "Bakiye", icon: Icons.cash },
  { href: "/veli/dersler", label: "Özel Ders", icon: Icons.lesson },
  { href: "/veli/takvim", label: "Takvim", icon: Icons.calendar },
  { href: "/veli/profil", label: "Profil", icon: Icons.user },
];

export function BottomNav() {
  const path = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 mx-auto flex max-w-lg border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] text-center text-xs">
      {ITEMS.map((it) => {
        const active = it.href === "/veli" ? path === "/veli" : path.startsWith(it.href) || (it.href === "/veli/bakiye" && (path.startsWith("/veli/gecmis") || path.startsWith("/veli/odeme")));
        return (
          <Link key={it.href} href={it.href} className={`flex flex-1 flex-col items-center gap-0.5 py-2 font-medium [&_svg]:h-6 [&_svg]:w-6 ${active ? "text-brand-600" : "text-slate-500"}`}>
            {it.icon}
            {it.label}
          </Link>
        );
      })}
    </nav>
  );
}
