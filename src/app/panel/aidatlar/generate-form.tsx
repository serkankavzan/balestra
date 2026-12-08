"use client";

import { useActionState } from "react";
import { generateDues, type DuesState } from "../actions";

export function GenerateDuesForm({ defaultPeriod }: { defaultPeriod: string }) {
  const [state, action, pending] = useActionState<DuesState, FormData>(generateDues, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <div>
        <label className="label">Dönem</label>
        <input className="input w-36" type="month" name="period" defaultValue={defaultPeriod} required />
      </div>
      <button className="btn-primary" disabled={pending}>{pending ? "Oluşturuluyor…" : "Aylık aidatları oluştur"}</button>
      {state.message && <p className="w-full text-sm text-emerald-700">{state.message}</p>}
      {state.error && <p className="w-full text-sm text-accent-500">{state.error}</p>}
    </form>
  );
}
