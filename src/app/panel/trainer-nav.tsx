"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icons } from "@/components/action-tile";

/** Antrenör alt menüsü: veli uygulamasıyla aynı görünüm (telefon ve bilgisayarda). */
const ITEMS = [
  { href: "/panel", label: "Ana Sayfa", icon: Icons.home },
  { href: "/panel/ozel-ders", label: "Özel Ders", icon: Icons.lesson },
  { href: "/panel/yoklama", label: "Yoklama", icon: Icons.check },
  { href: "/panel/takvim", label: "Takvim", icon: Icons.calendar },
  { href: "/panel/hesabim", label: "Hesabım", icon: Icons.user },
];

export function TrainerBottomNav() {
  const path = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-lg border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] text-center text-xs">
      {ITEMS.map((it) => {
        const active = it.href === "/panel" ? path === "/panel" : path.startsWith(it.href);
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
