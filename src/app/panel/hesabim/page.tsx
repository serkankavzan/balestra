import type { Metadata } from "next";
import Link from "next/link";
import { PANEL_ROLES, requireUser } from "@/lib/auth";
import { EmailForm, PasswordForm } from "@/app/hesap/forms";

export const metadata: Metadata = { title: "Hesabım" };

const ROLE: Record<string, string> = { ADMIN: "Yönetici", STAFF: "Personel", TRAINER: "Antrenör" };

/** Sade hesap sayfası (Serkan 2026-12-10): ad ve telefon sabit; e-posta / şifre yalnızca istenirse açılır. */
export default async function MyAccount({ searchParams }: PageProps<"/panel/hesabim">) {
  const user = await requireUser(PANEL_ROLES);
  const sp = await searchParams;
  const open = typeof sp.degistir === "string" ? sp.degistir : "";
  const link = "flex items-center justify-between rounded-xl bg-white px-4 py-3 font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50";
  return (
    <div className="max-w-xl space-y-4">
      <h1 className="text-2xl font-bold">Hesabım</h1>
      <section className="card space-y-2">
        <p className="text-xl font-bold text-slate-800">{user.name}</p>
        <p className="text-sm font-medium text-slate-500">{ROLE[user.role]}</p>
        {user.phone && <p className="text-slate-700">📞 {user.phone}</p>}
        <p className="text-slate-700">✉️ {user.email}</p>
      </section>

      {open === "eposta" ? (
        <section className="card space-y-3"><h2 className="font-semibold">E-posta adresini değiştir</h2><EmailForm email={user.email} /></section>
      ) : (
        <Link href="/panel/hesabim?degistir=eposta" className={link}>E-posta adresinizi değiştirmek ister misiniz? <span>›</span></Link>
      )}
      {open === "sifre" ? (
        <section className="card space-y-3"><h2 className="font-semibold">Şifreyi değiştir</h2><PasswordForm /></section>
      ) : (
        <Link href="/panel/hesabim?degistir=sifre" className={link}>🔒 Mevcut şifrenizi değiştirmek ister misiniz? <span>›</span></Link>
      )}
    </div>
  );
}
