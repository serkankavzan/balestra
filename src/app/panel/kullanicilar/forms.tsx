"use client";

import { useActionState } from "react";
import { addStaff, resetStaffPassword, type StaffState } from "./actions";

function Created({ s }: { s: StaffState }) {
  if (!s.password) return null;
  return (
    <div className="space-y-1 rounded-xl bg-emerald-50 p-4 text-emerald-900">
      <p className="font-semibold">✓ Giriş bilgileri hazır. Kişiye iletin (şifre bir daha gösterilmez):</p>
      <p>Adres: <b>portal.balestra.com.tr/giris</b></p>
      <p>E-posta: <b>{s.email}</b></p>
      <p>Geçici şifre: <b className="select-all font-mono text-lg">{s.password}</b></p>
      <p className="text-sm">İlk girişte kendi şifresini belirlemesi istenecek.</p>
    </div>
  );
}

export function AddStaffForm() {
  const [s, action, pending] = useActionState<StaffState, FormData>(addStaff, {});
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <div><label className="label">Ad soyad *</label><input name="name" required className="input h-12" /></div>
        <div><label className="label">E-posta *</label><input name="email" type="email" required className="input h-12" /></div>
        <div>
          <label className="label">Yetki</label>
          <select name="role" defaultValue="ADMIN" className="input h-12">
            <option value="ADMIN">Yönetici (her şey)</option>
            <option value="STAFF">Personel (kullanıcı yönetimi hariç)</option>
          </select>
        </div>
      </div>
      {s.error && <p className="text-sm font-medium text-red-700">{s.error}</p>}
      <Created s={s} />
      <button disabled={pending} className="btn-primary h-12 w-full rounded-xl">{pending ? "Açılıyor…" : "Girişi Aç"}</button>
    </form>
  );
}

export function ResetButton({ userId }: { userId: string }) {
  const [s, action, pending] = useActionState<StaffState>(resetStaffPassword.bind(null, userId), {});
  return s.password ? <Created s={s} /> : (
    <form action={action}><button disabled={pending} className="rounded-lg bg-white px-3 py-2 text-sm font-semibold ring-1 ring-slate-300">Yeni geçici şifre</button></form>
  );
}
