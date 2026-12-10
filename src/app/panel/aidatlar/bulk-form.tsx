"use client";

import { useActionState, useMemo, useState } from "react";
import { bulkCharge, type BulkState } from "../actions";
import { cityColor } from "@/lib/branch-color";

type Opt = { id: string; name: string };
type MemberOpt = Opt & { branch: string; group: string };

const tl = (kurus: number) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(kurus / 100);
const norm = (t: string) => t.toLocaleLowerCase("tr").normalize("NFD").replace(/[̀-ͯ]/g, "");

/**
 * Toplu Aidat (ay seçilir, herkese kendi sözleşme ücreti) ve Toplu Harcırah (tutar + açıklama).
 * Kime: herkese, şubeye, gruba ya da listeden seçilen sporculara.
 */
export function BulkChargeForm({ branches, groups, members, months, defaultMonth, defaultDue, charged }: {
  branches: Opt[]; groups: (Opt & { branch: string })[]; members: MemberOpt[];
  months: { value: string; label: string }[]; defaultMonth: string; defaultDue: string;
  /** dönem → sporcu → "borc" (aidat yazıldı) | "fatura" (faturası da kesildi) */
  charged: Record<string, Record<string, "borc" | "fatura">>;
}) {
  const [state, action, pending] = useActionState<BulkState, FormData>(bulkCharge, {});
  const [stale, setStale] = useState(false);
  const [v, setV] = useState({ category: "AIDAT", period: defaultMonth, description: "", amount: "", dueDate: defaultDue, target: "all" });
  const [scope, setScope] = useState<"all" | "branch" | "group" | "selected">("all");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const change = <K extends keyof typeof v>(k: K, val: string) => { setV({ ...v, [k]: val }); setStale(true); };
  const preview = !stale ? state.preview : undefined;
  const aidat = v.category === "AIDAT";
  const shown = useMemo(() => members.filter((m) => !q || norm(`${m.name} ${m.group} ${m.branch}`).includes(norm(q))), [members, q]);
  const done = (id: string) => (aidat ? charged[v.period]?.[id] : undefined);
  const monthLabel = months.find((m) => m.value === v.period)?.label ?? "";
  const toggle = (id: string) => { const n = new Set(picked); if (n.has(id)) n.delete(id); else n.add(id); setPicked(n); setStale(true); };

  return (
    <form action={action} className="space-y-3" onSubmit={() => setStale(false)}>
      <div className="grid grid-cols-2 gap-2">
        {[["AIDAT", "Toplu Aidat", "bg-brand-600 border-brand-600"], ["HARCIRAH", "Toplu Harcırah", "bg-amber-500 border-amber-500"]].map(([k, l, c]) => (
          <button key={k} type="button" onClick={() => change("category", k)}
            className={`h-14 rounded-xl border-2 text-lg font-bold ${v.category === k ? `${c} text-white` : "border-slate-200 bg-white text-slate-600"}`}>{l}</button>
        ))}
      </div>
      <input type="hidden" name="category" value={v.category} />

      {aidat ? (
        <div className="space-y-1">
          <label className="label">Hangi ayın aidatı?</label>
          <select name="period" value={v.period} onChange={(e) => change("period", e.target.value)} className="input h-12 text-base font-semibold">
            {months.map((m) => <option key={m.value} value={m.value}>{m.label} Aidatı</option>)}
          </select>
          <p className="text-xs text-slate-500">Her sporcuya sözleşmesinde anlaşılan aylık ücret yazılır; son ödeme günü ayın 5&apos;i. Aynı ay iki kez yazılmaz.</p>
        </div>
      ) : (
        <>
          <input name="description" value={v.description} onChange={(e) => change("description", e.target.value)} required minLength={2} maxLength={120}
            placeholder="Ne harcırahı? (örn. İzmir Müsabakası Harcırahı)" className="input h-12 text-base" />
          <div className="grid grid-cols-2 gap-2">
            <input name="amount" value={v.amount} onChange={(e) => change("amount", e.target.value)} required inputMode="decimal" placeholder="Kişi başı tutar (TL)" className="input h-12 text-base" />
            <input name="dueDate" type="date" required value={v.dueDate} onChange={(e) => change("dueDate", e.target.value)} className="input h-12" aria-label="Son ödeme günü" />
          </div>
        </>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {([["all", "Herkese"], ["branch", "Şubeye"], ["group", "Gruba"], ["selected", "Seçili sporculara"]] as const).map(([k, l]) => (
          <button key={k} type="button" onClick={() => {
            setScope(k); setStale(true);
            setV({ ...v, target: k === "all" ? "all" : k === "branch" ? `branch:${branches[0]?.id}` : k === "group" ? `group:${groups[0]?.id}` : "selected" });
          }}
            className={`h-12 rounded-xl border-2 font-semibold ${scope === k ? "border-slate-800 bg-slate-800 text-white" : "border-slate-200 bg-white text-slate-600"}`}>{l}</button>
        ))}
      </div>
      <input type="hidden" name="target" value={v.target} />
      <input type="hidden" name="memberIds" value={[...picked].filter((id) => !done(id)).join(",")} />
      {scope === "branch" && (
        <select value={v.target} onChange={(e) => change("target", e.target.value)} className="input h-12">{branches.map((b) => <option key={b.id} value={`branch:${b.id}`}>{b.name}</option>)}</select>
      )}
      {scope === "group" && (
        <select value={v.target} onChange={(e) => change("target", e.target.value)} className="input h-12">{groups.map((g) => <option key={g.id} value={`group:${g.id}`}>{g.name} · {g.branch}</option>)}</select>
      )}
      {scope === "selected" && (
        <div className="space-y-2 rounded-2xl bg-slate-50 p-3">
          <div className="flex items-center gap-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Sporcu, grup veya şube ara" className="input h-11 flex-1" />
            <span className="shrink-0 rounded-full bg-slate-800 px-3 py-1 text-sm font-semibold text-white">{[...picked].filter((id) => !done(id)).length} seçili</span>
            {picked.size > 0 && <button type="button" onClick={() => { setPicked(new Set()); setStale(true); }} className="text-sm text-slate-500">Temizle</button>}
          </div>
          <div className="grid max-h-80 gap-1 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((m) => {
              const d = done(m.id);
              return (
                <label key={m.id} title={d ? `${monthLabel} aidatı zaten yazıldı` : undefined}
                  className={`flex items-center gap-2 rounded-xl border-2 px-3 py-2 ${d ? "cursor-not-allowed border-transparent bg-slate-100 opacity-50" : `cursor-pointer bg-white ${picked.has(m.id) ? "border-slate-800" : "border-transparent"}`}`}>
                  <input type="checkbox" checked={!d && picked.has(m.id)} disabled={!!d} onChange={() => toggle(m.id)} className="h-5 w-5" />
                  <span className="flex-1 leading-tight">
                    <b className="block text-sm">{m.name}</b>
                    <span className={`text-xs ${cityColor(m.branch).text}`}>{m.group || m.branch}</span>
                    {d && <span className="block text-[11px] font-semibold text-slate-600">✓ {monthLabel} aidatı {d === "fatura" ? "yazıldı, faturası kesildi" : "yazıldı"}</span>}
                  </span>
                </label>
              );
            })}
            {shown.length === 0 && <p className="p-2 text-sm text-slate-500">Sonuç yok.</p>}
          </div>
        </div>
      )}

      {!stale && state.error && <p className="text-sm text-red-700">{state.error}</p>}
      {!stale && state.ok && <p className="rounded-xl bg-emerald-50 p-3 font-semibold text-emerald-800">✓ {state.ok}</p>}
      {preview ? (
        <div className="space-y-2 rounded-2xl bg-amber-50 p-4">
          <p className="text-amber-900">
            <b>{preview.label}</b> {aidat ? <b>{months.find((m) => m.value === v.period)?.label} aidatı</b> : <b>&quot;{v.description}&quot;</b>} yazılacak:
            {" "}<b>{preview.count} sporcu</b>, toplam <b>{tl(preview.total)}</b>.
            {preview.skipped > 0 && ` ${preview.skipped} sporcuda zaten var, atlanacak.`}
            {aidat && preview.noFee > 0 && ` ${preview.noFee} sporcunun sözleşme ücreti girilmemiş, onlara grup ücreti yazılır.`}
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setStale(true)} className="btn-secondary h-12 rounded-xl px-4">Vazgeç</button>
            <button name="step" value="confirm" disabled={pending} className="h-12 flex-1 rounded-xl bg-emerald-600 text-base font-bold text-white">
              {pending ? "Yazılıyor…" : `Evet, ${preview.count} sporcuya yaz`}
            </button>
          </div>
        </div>
      ) : (
        <button name="step" value="preview" disabled={pending} className={`h-14 w-full rounded-xl text-lg font-bold text-white ${aidat ? "bg-brand-600" : "bg-amber-500"}`}>
          {pending ? "Hesaplanıyor…" : aidat ? "Aidatı Yansıt" : "Harcırahı Yaz"}
        </button>
      )}
    </form>
  );
}
