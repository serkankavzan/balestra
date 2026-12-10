import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { EmailForm, ProfileForm } from "@/app/hesap/forms";

export const metadata: Metadata = { title: "Bilgilerimi Düzenle" };

export default async function EditMyInfo() {
  const user = await requireUser(["PARENT"]);
  return (
    <div className="space-y-4">
      <Link href="/veli/profil" className="text-sm text-brand-600">← Profil</Link>
      <h1 className="text-xl font-bold">✏️ Bilgilerimi Düzenle</h1>
      <div className="card space-y-3"><h2 className="font-semibold">Ad soyad ve telefon</h2><ProfileForm name={user.name} phone={user.phone ?? ""} /></div>
      <div className="card space-y-3"><h2 className="font-semibold">Giriş e-postası</h2><EmailForm email={user.email} /></div>
    </div>
  );
}
