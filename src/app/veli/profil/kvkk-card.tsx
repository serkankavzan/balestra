"use client";

import { useActionState, useState } from "react";
import { acceptKvkk, type KvkkState } from "@/app/veli/actions";

/** KVKK onayı (Serkan 2026-12-12): okunmadan ve işaretlenmeden sporcu bilgisi/belgesi girilemez. Sporcu başına ayrı. */
export function KvkkCard({ memberId, memberName, title, text }: { memberId: string; memberName: string; title: string; text: string }) {
  const [state, action, pending] = useActionState<KvkkState, FormData>(acceptKvkk.bind(null, memberId), {});
  const [ok, setOk] = useState(false);
  return (
    <form action={action} className="overflow-hidden rounded-2xl bg-white shadow-sm ring-2 ring-amber-300">
      <div className="flex items-center gap-2 bg-amber-100 px-4 py-3">
        <span className="text-lg">🔏</span>
        <h2 className="flex-1 text-sm font-bold text-amber-900">KVKK formu · {memberName}</h2>
      </div>
      <div className="space-y-3 p-4">
        <p className="text-sm text-slate-700">
          <b>{memberName}</b> için bilgi, fotoğraf ve kimlik yükleyebilmeniz için önce aşağıdaki formu okuyup onaylamanız gerekiyor.
        </p>
        <div className="max-h-64 overflow-y-auto whitespace-pre-line rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-800 ring-1 ring-slate-200">
          <p className="mb-2 font-bold">{title}</p>
          {text}
        </div>
        <label className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-slate-900 ring-1 ring-amber-200">
          <input type="checkbox" name="ok" value="1" checked={ok} onChange={(e) => setOk(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0" />
          Okudum, anladım ve onaylıyorum.
        </label>
        {state.error && <p className="text-sm text-red-700">{state.error}</p>}
        <button disabled={!ok || pending} className="btn-primary h-11 w-full rounded-xl text-sm disabled:opacity-40">
          {pending ? "Kaydediliyor…" : "✍️ Onaylıyorum ve imzalıyorum"}
        </button>
      </div>
    </form>
  );
}
