"use client";

import { useState } from "react";
import { cancelAction, sendAction } from "./actions";

const KIND: Record<string, { label: string; cls: string }> = {
  BORC: { label: "Borç hatırlatma", cls: "bg-rose-100 text-rose-800" },
  ODEME: { label: "Ödeme alındı", cls: "bg-emerald-100 text-emerald-800" },
  DUYURU: { label: "Mesaj", cls: "bg-sky-100 text-sky-800" },
};

export type Row = { id: string; parent: string; phone: string; kind: string; text: string | null; problem: string | null; failed: string | null };

/** Bekleyen mesajlar: tek tek ya da seçerek toplu gönderim, her zaman onay sorusuyla. */
export function QueueForm({ rows, ready }: { rows: Row[]; ready: boolean }) {
  const ok = rows.filter((r) => !r.problem);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const all = sel.size === ok.length && ok.length > 0;
  return (
    <form
      onSubmit={(e) => {
        const btn = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        const send = btn?.dataset.kind === "send";
        const n = btn?.name === "one" ? 1 : sel.size;
        if (send && !confirm(`${n} veliye WhatsApp mesajı GÖNDERİLECEK. Onaylıyor musunuz?`)) { e.preventDefault(); return; }
        setBusy(true);
      }}
      className="space-y-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex h-11 items-center gap-2 rounded-xl bg-white px-3 text-sm font-semibold text-slate-700">
          <input type="checkbox" className="h-5 w-5" checked={all} onChange={() => setSel(all ? new Set() : new Set(ok.map((r) => r.id)))} />
          Hepsini seç ({ok.length})
        </label>
        <button formAction={sendAction} data-kind="send" disabled={!ready || !sel.size || busy}
          className="h-11 rounded-xl bg-green-600 px-4 font-bold text-white disabled:opacity-40">
          {busy ? "Gönderiliyor…" : `✅ Seçilenleri gönder (${sel.size})`}
        </button>
        <button formAction={cancelAction} disabled={!sel.size || busy} className="h-11 rounded-xl bg-red-900 px-4 font-semibold text-white hover:bg-red-950 disabled:opacity-40">
          ↩ Seçilenleri geri çek
        </button>
      </div>
      {[...sel].map((id) => <input key={id} type="hidden" name="id" value={id} />)}
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.id} className={`flex flex-wrap items-start gap-3 rounded-2xl bg-white p-3 shadow-sm ring-2 ${r.problem ? "ring-slate-200 opacity-70" : sel.has(r.id) ? "ring-green-500" : "ring-transparent"}`}>
            <input type="checkbox" className="mt-1 h-6 w-6" disabled={!!r.problem} checked={sel.has(r.id)} onChange={() => toggle(r.id)} />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="flex flex-wrap items-center gap-2">
                <b>{r.parent}</b>
                <span className="text-sm text-slate-500">{r.phone}</span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${KIND[r.kind]?.cls ?? "bg-slate-100"}`}>{KIND[r.kind]?.label ?? r.kind}</span>
              </p>
              {r.text && <p className="whitespace-pre-line rounded-xl bg-green-50 p-2 text-sm text-slate-700">{r.text}</p>}
              {r.problem && <p className="text-sm font-semibold text-amber-700">⚠️ {r.problem}</p>}
              {r.failed && <p className="text-sm font-semibold text-red-700">Önceki deneme başarısız: {r.failed}</p>}
            </div>
            <div className="flex flex-col gap-2">
              {!r.problem && (
                <button formAction={sendAction} name="one" value={r.id} data-kind="send" disabled={!ready || busy}
                  className="h-11 rounded-xl bg-green-600 px-4 font-semibold text-white disabled:opacity-40">Gönder</button>
              )}
              <button formAction={cancelAction} name="one" value={r.id} disabled={busy} className="h-11 rounded-xl bg-red-900 px-4 text-sm font-semibold text-white hover:bg-red-950">↩ Geri çek</button>
            </div>
          </li>
        ))}
      </ul>
    </form>
  );
}
