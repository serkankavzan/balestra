import type { Metadata } from "next";
import { PANEL_ROLES, requireUser } from "@/lib/auth";
import { EmailForm, PasswordForm, ProfileForm } from "@/app/hesap/forms";

export const metadata: Metadata = { title: "Hesabım" };

const ROLE: Record<string, string> = { ADMIN: "Yönetici", STAFF: "Personel", TRAINER: "Antrenör" };

export default async function MyAccount() {
  const user = await requireUser(PANEL_ROLES);
  return (
    <div className="max-w-xl space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Hesabım</h1>
        <p className="text-slate-500">{user.name} · {ROLE[user.role]}</p>
      </div>
      <section className="card space-y-3"><h2 className="font-semibold">Bilgilerim</h2><ProfileForm name={user.name} phone={user.phone ?? ""} /></section>
      <section className="card space-y-3"><h2 className="font-semibold">Giriş e-postası</h2><EmailForm email={user.email} /></section>
      <section className="card space-y-3"><h2 className="font-semibold">Şifre</h2><PasswordForm /></section>
    </div>
  );
}
