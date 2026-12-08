import Link from "next/link";
import { redirect } from "next/navigation";
import { parentHasActiveChild, requireUser } from "@/lib/auth";
import { LogoutButton } from "@/components/logout-button";
import { BottomNav } from "./bottom-nav";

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
      <BottomNav />
    </div>
  );
}
