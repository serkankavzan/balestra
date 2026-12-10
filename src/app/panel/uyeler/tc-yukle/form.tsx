"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { tcBulk, type TcRow, type TcState } from "./actions";

const LABEL: Record<TcRow["status"], { t: string; c: string }> = {
  ok: { t: "Eklenecek", c: "bg-emerald-100 text-emerald-800" },
  change: { t: "Değişecek (eski TC farklı)", c: "bg-amber-100 text-amber-800" },
  same: { t: "✓ Sistemde kayıtlı", c: "bg-slate-100 text-slate-700" },
  nomatch: { t: "Sporcu bulunamadı", c: "bg-rose-100 text-rose-700" },
  many: { t: "Aynı isimde birden çok sporcu", c: "bg-rose-100 text-rose-700" },
  empty: { t: "TC yazılmamış", c: "bg-rose-100 text-rose-700" },
  invalid: { t: "TC geçersiz (hane kontrolü tutmuyor)", c: "bg-rose-100 text-rose-700" },
  dup: { t: "Aynı TC listede birden çok kez", c: "bg-rose-100 text-rose-700" },
};

export function TcBulkForm() {
  const [state, action, pending] = useActionState<TcState, FormData>(tcBulk, {});
  const [text, setText] = useState("");
  const rows = state.rows ?? [];
  const toSave = rows.filter((r) => r.status === "ok" || r.status === "change").length;
  const problems = rows.filter((r) => !["ok", "change", "same"].includes(r.status));
  return (
    <form action={action} className="space-y-4">
      <div className="card space-y-2">
        <label className="label">Liste (her satırda: AD SOYAD ve TC; Excel&apos;den kopyalayıp yapıştırabilirsiniz)</label>
        <textarea name="liste" rows={10} value={text} onChange={(e) => setText(e.target.value)} className="input min-h-48 font-mono text-sm" placeholder={"AD SOYAD\t12345678901"} />
        <div className="flex flex-wrap gap-2">
          <button name="mode" value="kontrol" disabled={pending} className="btn-secondary h-12 px-5">🔍 Kontrol et</button>
          {toSave > 0 && <button name="mode" value="kaydet" disabled={pending} className="h-12 rounded-xl bg-emerald-600 px-5 font-semibold text-white">💾 {toSave} sporcuya kaydet</button>}
        </div>
      </div>
      {state.saved != null && <p className="rounded-xl bg-emerald-50 p-3 font-semibold text-emerald-800">✓ {state.saved} sporcunun TC&apos;si kaydedildi.</p>}
      {rows.length > 0 && (
        <div className="card space-y-2">
          <h2 className="text-lg font-semibold">{rows.length} satır · {toSave} kaydedilecek · {problems.length} sorunlu</h2>
          <table className="table">
            <thead><tr><th>Listedeki ad</th><th>Sistemdeki sporcu</th><th>Durum</th></tr></thead>
            <tbody>
              {[...problems, ...rows.filter((r) => !problems.includes(r))].map((r, i) => (
                <tr key={i}>
                  <td>{r.name}</td>
                  <td>{r.memberId ? <><Link href={`/panel/uyeler/${r.memberId}`}>{r.memberName}</Link>{r.fuzzy && <span className="ml-2 rounded-full bg-amber-100 px-2 text-xs font-semibold text-amber-800">benzer isim, kontrol edin</span>}</> : "—"}</td>
                  <td><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${LABEL[r.status].c}`}>{LABEL[r.status].t}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {state.missing && state.missing.length > 0 && (
        <div className="card space-y-2">
          <h2 className="font-semibold">Listede olmayan, TC&apos;si de girilmemiş aktif sporcular ({state.missing.length})</h2>
          <div className="flex flex-wrap gap-2">{state.missing.map((m) => <Link key={m.id} href={`/panel/uyeler/${m.id}`} className="rounded-full bg-slate-100 px-3 py-1 text-sm">{m.name}</Link>)}</div>
        </div>
      )}
    </form>
  );
}
