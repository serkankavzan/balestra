import Link from "next/link";
import { redirect } from "next/navigation";
import { parentHasActiveChild, requireUser } from "@/lib/auth";
import { LogoutButton } from "@/components/logout-button";
import { BottomNav } from "./bottom-nav";
import { BackForward, CartButton } from "./header-nav";
import { WhatsAppButton } from "./whatsapp-button";

export default async function ParentLayout({ children }: LayoutProps<"/veli">) {
  const user = await requireUser(["PARENT"]);
  if (!(await parentHasActiveChild(user.id))) {
    redirect("/giris?durum=pasif");
  }
  return (
    <div className="mx-auto min-h-screen max-w-lg pb-20">
      <header className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-brand-600 px-3 py-3 text-white">
        <BackForward />
        <Link href="/veli" className="flex min-w-0 flex-1 items-center gap-2 truncate font-bold">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" className="h-8 w-8" />
          {user.club.name}
        </Link>
        <CartButton />
        <LogoutButton className="!text-white/80 hover:!text-white" />
      </header>
      <main className="p-4">{children}</main>
      <WhatsAppButton />
      <BottomNav />
    </div>
  );
}
