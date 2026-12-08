"use client";

import { useActionState } from "react";
import { importClubOnFile, type ImportState } from "./actions";

export function ImportForm() {
  const [state, action, pending] = useActionState<ImportState, FormData>(importClubOnFile, {});
  const s = state.summary;
  return (
    <form action={action} className="space-y-4">
      <input type="file" name="file" accept=".json,application/json" required className="block text-sm" />
      <button className="btn-primary" disabled={pending}>
        {pending ? "Aktarılıyor… (1-2 dakika sürebilir)" : "Verileri aktar"}
      </button>
      {state.error && <p className="text-sm text-accent-500">{state.error}</p>}
      {s && (
        <ul className="rounded-lg bg-emerald-50 p-4 text-sm text-emerald-900">
          <li>Şube: {s.branches}, grup: {s.groups}</li>
          <li>Sporcu: {s.members} (aktif {s.activeMembers})</li>
          <li>Veli hesabı: {s.parents} ({s.parentsCreated} yeni{s.parentsSkipped ? `, ${s.parentsSkipped} atlandı` : ""}); e-postası olmayan sporcu: {s.membersWithoutEmail}</li>
          <li>Borç kaydı: {s.invoices} ({s.paid} ödenmiş, {s.open} açık, {s.cancelled} iptal)</li>
        </ul>
      )}
    </form>
  );
}
