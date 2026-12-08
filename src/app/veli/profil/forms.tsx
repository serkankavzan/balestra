"use client";

import { useActionState } from "react";
import { changePassword, updatePhone, type ProfileState } from "../actions";

function Msg({ s }: { s: ProfileState }) {
  if (s.error) return <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{s.error}</p>;
  if (s.ok) return <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">✓ {s.ok}</p>;
  return null;
}

export function PhoneForm({ phone }: { phone: string }) {
  const [state, action, pending] = useActionState<ProfileState, FormData>(updatePhone, {});
  return (
    <form action={action} className="card space-y-3">
      <h2 className="font-semibold">Telefon</h2>
      <input name="phone" type="tel" defaultValue={phone} placeholder="05xx xxx xx xx" className="input h-12 text-lg" aria-label="Telefon" />
      <Msg s={state} />
      <button disabled={pending} className="btn-primary h-12 w-full text-base">{pending ? "Kaydediliyor…" : "Telefonu Kaydet"}</button>
    </form>
  );
}

export function PasswordForm() {
  const [state, action, pending] = useActionState<ProfileState, FormData>(changePassword, {});
  return (
    <form action={action} className="card space-y-3">
      <h2 className="font-semibold">Şifre Değiştir</h2>
      <input name="current" type="password" autoComplete="current-password" required placeholder="Mevcut şifre" aria-label="Mevcut şifre" className="input h-12" />
      <input name="next" type="password" autoComplete="new-password" required minLength={8} placeholder="Yeni şifre (en az 8 karakter)" aria-label="Yeni şifre" className="input h-12" />
      <input name="again" type="password" autoComplete="new-password" required minLength={8} placeholder="Yeni şifre (tekrar)" aria-label="Yeni şifre tekrar" className="input h-12" />
      <Msg s={state} />
      <button disabled={pending} className="btn-primary h-12 w-full text-base">{pending ? "Kaydediliyor…" : "Şifreyi Değiştir"}</button>
    </form>
  );
}
