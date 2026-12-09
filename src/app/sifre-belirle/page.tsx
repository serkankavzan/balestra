import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser, homeFor } from "@/lib/auth";
import { FirstPasswordForm } from "../hesap/forms";
import { LogoutButton } from "@/components/logout-button";

export const metadata: Metadata = { title: "Şifrenizi belirleyin" };

export default async function FirstPasswordPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/giris");
  if (!user.mustChangePassword) redirect(homeFor(user.role));
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center p-4">
      <div className="card space-y-4">
        <div className="text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" className="mx-auto h-16 w-16" />
          <h1 className="mt-2 text-xl font-bold">Hoş geldiniz, {user.name.split(" ")[0]}</h1>
          <p className="text-sm text-slate-600">Size verilen geçici şifreyle girdiniz. Devam etmek için kendi şifrenizi belirleyin.</p>
          <p className="mt-1 text-xs text-slate-500">Giriş e-postanız: {user.email}</p>
        </div>
        <FirstPasswordForm />
        <div className="text-center"><LogoutButton /></div>
      </div>
    </div>
  );
}
