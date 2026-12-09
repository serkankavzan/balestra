"use client";

import { useActionState, useState } from "react";
import { bulkCharge, type BulkState } from "../actions";

type Opt = { id: string; name: string };

const TYPES = [
  { key: "HARCIRAH", label: "Harcırah" },
  { key: "KIYAFET", label: "Kıyafet" },
  { key: "EKIPMAN", label: "Ekipman" },
];

const tl = (kurus: number) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(kurus / 100);

/** Toplu borç: tutar ve açıklama yazılır, herkese / şubeye / gruba / tek sporcuya borç olarak gider. */
export function BulkChargeForm({ branches, groups, members, defaultDue }: {
  branches: Opt[]; groups: (Opt & { branch: string })[]; members: (Opt & { branch: string })[]; defaultDue: string;
}) {
  const [state, action, pending] = useActionState<BulkState, FormData>(bulkCharge, {});
  const [scope, setScope] = useState<"all" | "branch" | "group" | "member">("all");
  const [stale, setStale] = useState(false);
  // React formu gönderimden sonra sıfırlar; değerleri burada tutuyoruz ki onay adımında kaybolmasın
  const [v, setV] = useState({ category: "HARCIRAH", description: "", amount: "", dueDate: defaultDue, target: "all" });
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => { setV({ ...v, [k]: e.target.value }); setStale(true); };
  const reset = () => { setV({ ...v, description: "", amount: "" }); setStale(true); };
  const preview = !stale ? state.preview : undefined;

  return (
    <form action={action} className="space-y-3" onSubmit={() => setStale(false)}>
      <div className="grid grid-cols-3 gap-2">
        {TYPES.map((t) => (
          <label key={t.key} className="flex h-12 cursor-pointer items-center justify-center rounded-xl border-2 border-slate-200 bg-white font-semibold text-slate-600 has-checked:border-amber-500 has-checked:bg-amber-500 has-checked:text-white">
            <input type="radio" name="category" value={t.key} checked={v.category === t.key} onChange={set("category")} className="sr-only" />{t.label}
          </label>
        ))}
      </div>
      <input name="description" value={v.description} onChange={set("description")} required minLength={2} maxLength={120} placeholder="Açıklama (örn. İzmir Harcırahı)" className="input h-12 text-base" />
      <div className="grid grid-cols-2 gap-2">
        <input name="amount" value={v.amount} onChange={set("amount")} required inputMode="decimal" placeholder="Tutar (TL)" className="input h-12 text-base" />
        <input name="dueDate" type="date" required value={v.dueDate} onChange={set("dueDate")} className="input h-12" aria-label="Son ödeme günü" />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {([["all", "Herkese"], ["branch", "Şubeye"], ["group", "Gruba"], ["member", "Tek sporcuya"]] as const).map(([k, l]) => (
          <button key={k} type="button" onClick={() => { setScope(k); setV({ ...v, target: k === "all" ? "all" : k === "branch" ? `branch:${branches[0]?.id}` : k === "group" ? `group:${groups[0]?.id}` : `member:${members[0]?.id}` }); setStale(true); }}
            className={`h-12 rounded-xl border-2 font-semibold ${scope === k ? "border-brand-600 bg-brand-600 text-white" : "border-slate-200 bg-white text-slate-600"}`}>{l}</button>
        ))}
      </div>
      <input type="hidden" name="target" value={v.target} />
      {scope === "branch" && (
        <select value={v.target} onChange={set("target")} className="input h-12">{branches.map((b) => <option key={b.id} value={`branch:${b.id}`}>{b.name}</option>)}</select>
      )}
      {scope === "group" && (
        <select value={v.target} onChange={set("target")} className="input h-12">{groups.map((g) => <option key={g.id} value={`group:${g.id}`}>{g.name} · {g.branch}</option>)}</select>
      )}
      {scope === "member" && (
        <select value={v.target} onChange={set("target")} className="input h-12">{members.map((m) => <option key={m.id} value={`member:${m.id}`}>{m.name} · {m.branch}</option>)}</select>
      )}

      {!stale && state.error && <p className="text-sm text-red-700">{state.error}</p>}
      {!stale && state.ok && <p className="rounded-xl bg-emerald-50 p-3 font-semibold text-emerald-800">✓ {state.ok}</p>}
      {preview ? (
        <div className="space-y-2 rounded-2xl bg-amber-50 p-4">
          <p className="text-amber-900">
            <b>{preview.label}</b> borç yazılacak: <b>{preview.count} sporcu</b>, toplam <b>{tl(preview.total)}</b>.
            {preview.skipped > 0 && ` ${preview.skipped} sporcuda bu borç zaten var, atlanacak.`}
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={reset} className="btn-secondary h-12 rounded-xl px-4">Vazgeç</button>
            <button name="step" value="confirm" disabled={pending} className="h-12 flex-1 rounded-xl bg-amber-500 text-base font-bold text-white">
              {pending ? "Yazılıyor…" : `Evet, ${preview.count} sporcuya yaz`}
            </button>
          </div>
        </div>
      ) : (
        <button name="step" value="preview" disabled={pending} className="h-14 w-full rounded-xl bg-amber-500 text-lg font-bold text-white">
          {pending ? "Hesaplanıyor…" : "Borç Olarak Yaz"}
        </button>
      )}
    </form>
  );
}
