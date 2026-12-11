"use client";

import { useActionState, useEffect, useState } from "react";
import { unlinkGuardian, updateGuardian, type GuardianEditState } from "../../actions";
import { ResetPasswordButton } from "./reset-password";

type G = { userId: string; relation: string; user: { name: string; email: string; phone: string | null; passwordHash: string | null } };

/** Veli hesabı satırı + ✏️ Düzenle (Serkan 2026-12-11: hatalı veli bilgisi düzeltilebilsin). */
export function GuardianEdit({ g, memberId }: { g: G; memberId: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<GuardianEditState, FormData>(updateGuardian, {});
  useEffect(() => {
    const check = () => { if (location.hash === `#veli-${g.userId}`) setOpen(true); };
    check();
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, [g.userId]);
  return (
    <div id={`veli-${g.userId}`} className="scroll-mt-24 py-2 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <b>{g.user.name}</b> <span className="text-slate-600">({g.relation})</span>
        <span className="text-slate-700">{g.user.email}{g.user.phone && ` · ${g.user.phone}`}</span>
        <button type="button" onClick={() => setOpen(!open)} className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-800 ring-1 ring-slate-300">
          ✏️ {open ? "Kapat" : "Düzenle"}
        </button>
      </div>
      <ResetPasswordButton parentId={g.userId} hasPassword={Boolean(g.user.passwordHash)} />
      {open && (
        <form action={action} className="mt-2 grid gap-2 rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200 sm:grid-cols-2">
          <input type="hidden" name="parentId" value={g.userId} />
          <input type="hidden" name="memberId" value={memberId} />
          <div><label className="label">Ad soyad</label><input className="input h-9" name="name" defaultValue={g.user.name} required /></div>
          <div><label className="label">E-posta (giriş adı)</label><input className="input h-9" name="email" type="email" defaultValue={g.user.email} required /></div>
          <div><label className="label">Telefon</label><input className="input h-9" name="phone" type="tel" defaultValue={g.user.phone ?? ""} /></div>
          <div>
            <label className="label">Yakınlık</label>
            <select className="input h-9" name="relation" defaultValue={g.relation}>
              <option>Anne</option><option>Baba</option><option>Veli</option><option>Kendisi</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <button className="btn-primary h-9 rounded-lg px-4 text-sm" disabled={pending}>{pending ? "Kaydediliyor…" : "Kaydet"}</button>
            {state.ok && <span className="text-sm text-emerald-700">✓ {state.ok}</span>}
            {state.error && <span className="text-sm text-red-700">{state.error}</span>}
            <button type="button" className="ml-auto text-xs text-red-700 underline"
              onClick={async () => { if (window.confirm(`${g.user.name} bu sporcudan ayrılsın mı? (Veli hesabı silinmez)`)) await unlinkGuardian(g.userId, memberId); }}>
              Bu sporcudan ayır
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
