"use client";

import { useActionState } from "react";
import { changeEmail, changePassword, setFirstPassword, updateProfile, type AccountState } from "./actions";

function Msg({ s }: { s: AccountState }) {
  if (s.error) return <p className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700">{s.error}</p>;
  if (s.ok) return <p className="rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800">✓ {s.ok}</p>;
  return null;
}

export function FirstPasswordForm() {
  const [s, action, pending] = useActionState<AccountState, FormData>(setFirstPassword, {});
  return (
    <form action={action} className="space-y-3">
      <div><label className="label">Yeni şifre (en az 8 karakter)</label><input type="password" name="next" required minLength={8} autoComplete="new-password" className="input h-12" /></div>
      <div><label className="label">Yeni şifre tekrar</label><input type="password" name="again" required minLength={8} autoComplete="new-password" className="input h-12" /></div>
      <Msg s={s} />
      <button disabled={pending} className="btn-primary h-14 w-full rounded-2xl text-lg">{pending ? "Kaydediliyor…" : "Şifremi Belirle ve Gir"}</button>
    </form>
  );
}

export function ProfileForm({ name, phone }: { name: string; phone: string }) {
  const [s, action, pending] = useActionState<AccountState, FormData>(updateProfile, {});
  return (
    <form action={action} className="space-y-3">
      <div><label className="label">Ad soyad</label><input name="name" defaultValue={name} required className="input h-12" /></div>
      <div><label className="label">Telefon</label><input name="phone" type="tel" defaultValue={phone} placeholder="05xx xxx xx xx" className="input h-12" /></div>
      <Msg s={s} />
      <button disabled={pending} className="btn-primary h-12 w-full rounded-xl">Kaydet</button>
    </form>
  );
}

export function EmailForm({ email }: { email: string }) {
  const [s, action, pending] = useActionState<AccountState, FormData>(changeEmail, {});
  return (
    <form action={action} className="space-y-3">
      <p className="text-sm text-slate-600">Şu anki giriş e-postanız: <b>{email}</b></p>
      <div><label className="label">Yeni e-posta</label><input name="email" type="email" required className="input h-12" /></div>
      <div><label className="label">Onay için şifreniz</label><input name="current" type="password" required autoComplete="current-password" className="input h-12" /></div>
      <Msg s={s} />
      <button disabled={pending} className="btn-primary h-12 w-full rounded-xl">E-postayı Değiştir</button>
    </form>
  );
}

export function PasswordForm() {
  const [s, action, pending] = useActionState<AccountState, FormData>(changePassword, {});
  return (
    <form action={action} className="space-y-3">
      <div><label className="label">Mevcut şifre</label><input type="password" name="current" required autoComplete="current-password" className="input h-12" /></div>
      <div><label className="label">Yeni şifre</label><input type="password" name="next" required minLength={8} autoComplete="new-password" className="input h-12" /></div>
      <div><label className="label">Yeni şifre tekrar</label><input type="password" name="again" required minLength={8} autoComplete="new-password" className="input h-12" /></div>
      <Msg s={s} />
      <button disabled={pending} className="btn-primary h-12 w-full rounded-xl">Şifreyi Değiştir</button>
    </form>
  );
}
