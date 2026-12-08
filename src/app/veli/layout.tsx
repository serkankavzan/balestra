import Link from "next/link";
import { redirect } from "next/navigation";
import { parentHasActiveChild, requireUser } from "@/lib/auth";
import { LogoutButton } from "@/components/logout-button";

export default async function ParentLayout({ children }: LayoutProps<"/veli">) {
  const user = await requireUser(["PARENT"]);
  if (!(await parentHasActiveChild(user.id))) {
    redirect("/giris?durum=pasif");
  }
  return (
    <div className="mx-auto min-h-screen max-w-lg bg-slate-50 pb-20">
      <header className="sticky top-0 z-10 flex items-center justify-between bg-brand-600 px-4 py-3 text-white">
        <Link href="/veli" className="flex items-center gap-2 font-bold">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" className="h-7 w-7 rounded-md ring-1 ring-white/30" />
          {user.club.name}
        </Link>
        <LogoutButton className="!text-white/80 hover:!text-white" />
      </header>
      <main className="p-4">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 mx-auto flex max-w-lg border-t border-slate-200 bg-white text-center text-sm">
        <Link href="/veli" className="flex-1 py-3 font-medium text-brand-600">Ödemeler</Link>
        <Link href="/veli/market" className="flex-1 py-3 font-medium text-slate-600">Market</Link>
        <Link href="/veli/gecmis" className="flex-1 py-3 text-slate-600">Geçmiş</Link>
      </nav>
    </div>
  );
}
