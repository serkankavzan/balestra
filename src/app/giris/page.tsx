import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser, homeFor, parentHasActiveChild } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Giriş" };

export default async function LoginPage({ searchParams }: PageProps<"/giris">) {
  const user = await getCurrentUser();
  if (user && (user.role !== "PARENT" || (await parentHasActiveChild(user.id)))) redirect(homeFor(user.role));
  const inactive = (await searchParams).durum === "pasif";
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-600 to-brand-700 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-xl">
        <div className="mb-6 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" className="mx-auto mb-3 h-14 w-14" />
          <h1 className="text-2xl font-bold text-brand-600">Balestra</h1>
          <p className="text-sm text-slate-500">Kulüp ve veli girişi</p>
        </div>
        {inactive && (
          <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            Kulüpte aktif sporcu kaydınız bulunmuyor. Bilgi için kulüple iletişime geçin.
          </p>
        )}
        <LoginForm />
        <p className="mt-4 text-center text-xs text-slate-500">
          <Link href="/" className="hover:text-brand-600">← Portala dön</Link>
        </p>
      </div>
    </main>
  );
}
