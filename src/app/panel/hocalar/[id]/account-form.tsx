"use client";

import { useActionState } from "react";
import { trainerAccount, type TrainerAccountState } from "../../ozel-ders/actions";

export function TrainerAccountForm({ coachId, email }: { coachId: string; email: string | null }) {
  const [state, action, pending] = useActionState<TrainerAccountState, FormData>(trainerAccount, {});
  if (state.password) {
    return (
      <div className="space-y-2 rounded-xl bg-emerald-50 p-4 text-emerald-900">
        <p className="font-semibold">✓ Antrenör girişi hazır. Bu bilgileri hocaya iletin (şifre bir daha gösterilmez):</p>
        <p>E-posta: <b>{state.email}</b></p>
        <p>Geçici şifre: <b className="select-all font-mono text-lg">{state.password}</b></p>
        <p className="text-sm">Giriş adresi: portal.balestra.com.tr/giris</p>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="coachId" value={coachId} />
      {email ? (
        <p className="text-sm text-slate-600">Giriş e-postası: <b>{email}</b></p>
      ) : (
        <div>
          <label className="label">Hocanın e-postası *</label>
          <input name="email" type="email" required className="input h-12" placeholder="ornek@mail.com" />
        </div>
      )}
      {state.error && <p className="text-sm font-medium text-red-700">{state.error}</p>}
      <button disabled={pending} className="btn-primary h-12 w-full rounded-xl disabled:opacity-60">
        {pending ? "Hazırlanıyor…" : email ? "Yeni şifre ver" : "Antrenör girişi aç"}
      </button>
    </form>
  );
}
