"use client";

import { useActionState } from "react";
import { addGuardian, type GuardianState } from "../../actions";

export function GuardianForm({ memberId }: { memberId: string }) {
  const [state, action, pending] = useActionState<GuardianState, FormData>(addGuardian, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="memberId" value={memberId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="label">Veli adı soyadı *</label><input className="input" name="name" required /></div>
        <div><label className="label">E-posta *</label><input className="input" name="email" type="email" required /></div>
        <div><label className="label">Telefon</label><input className="input" name="phone" type="tel" placeholder="+905xxxxxxxxx" /></div>
        <div>
          <label className="label">Yakınlık</label>
          <select className="input" name="relation" defaultValue="Anne">
            <option>Anne</option><option>Baba</option><option>Veli</option><option>Kendisi</option>
          </select>
        </div>
      </div>
      {state.error && <p className="text-sm text-accent-500">{state.error}</p>}
      {state.created && (
        <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
          Veli hesabı açıldı. Bu bilgileri veliye iletin (şifre bir daha gösterilmez):
          <div className="mt-1 font-mono">E-posta: {state.created.email}<br />Şifre: {state.created.password}</div>
        </div>
      )}
      {state.linked && <p className="text-sm text-emerald-700">{state.linked} hesabı bu üyeye bağlandı.</p>}
      <button className="btn-secondary" disabled={pending}>{pending ? "Kaydediliyor…" : "Veli ekle"}</button>
    </form>
  );
}
