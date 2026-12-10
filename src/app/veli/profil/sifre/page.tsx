import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { PasswordForm } from "@/app/hesap/forms";

export const metadata: Metadata = { title: "Şifre Değiştir" };

export default async function ChangePassword() {
  await requireUser(["PARENT"]);
  return (
    <div className="space-y-4">
      <Link href="/veli/profil" className="text-sm text-brand-600">← Profil</Link>
      <h1 className="text-xl font-bold">🔒 Şifre Değiştir</h1>
      <div className="card"><PasswordForm /></div>
    </div>
  );
}
