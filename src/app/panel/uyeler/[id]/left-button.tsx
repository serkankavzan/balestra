"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { markMemberLeft } from "../../actions";

function Submit({ ok, name }: { ok: boolean; name: string }) {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending || !ok} className="btn-danger h-11 flex-1 rounded-xl text-sm disabled:opacity-40"
      onClick={(e) => { if (!window.confirm(`${name} ayrıldı olarak işaretlenecek. Son kez onaylıyor musunuz?`)) e.preventDefault(); }}>
      {pending ? "İşleniyor…" : "Evet, ayrıldı olarak işaretle"}
    </button>
  );
}

export function LeftButton({ memberId, name, guardianCount, futureCount }: {
  memberId: string;
  name: string;
  guardianCount: number;
  futureCount: number;
}) {
  const [open, setOpen] = useState(false);
  const [ok, setOk] = useState(false);
  const today = new Date().toISOString().slice(0, 10);

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-danger h-9 rounded-lg px-4 text-sm">
        Sporcu Ayrıldı
      </button>
    );
  }

  return (
    <form action={markMemberLeft} className="w-full rounded-2xl border-2 border-accent-500 bg-red-50 p-5 sm:max-w-md">
      <input type="hidden" name="memberId" value={memberId} />
      <p className="text-lg font-bold text-accent-500">{name} kulüpten ayrıldı mı?</p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
        <li>Sporcu <b>pasif</b> olur, aidat listelerine girmez.</li>
        <li>Veli portalında artık <b>görünmez</b>{guardianCount > 0 && "; başka aktif sporcusu olmayan veli giriş yapamaz"}.</li>
        <li>Ayrılış ayından sonraki {futureCount > 0 ? <b>{futureCount} açık borç</b> : "açık borçlar"} iptal edilir. Geçmiş borçlar durur.</li>
      </ul>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label">Ayrılış tarihi</label>
          <input type="date" name="leftAt" defaultValue={today} required className="input h-11" />
        </div>
        <div>
          <label className="label">Not (isteğe bağlı)</label>
          <input name="leftNote" placeholder="Örn. taşındı" className="input h-11" />
        </div>
      </div>
      <label className="mt-4 flex items-center gap-2 rounded-lg bg-white p-2 text-sm font-semibold ring-1 ring-red-200">
        <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} className="h-5 w-5" />
        Eminim, {name} kulüpten ayrıldı.
      </label>
      <div className="mt-3 flex gap-3">
        <button type="button" onClick={() => { setOpen(false); setOk(false); }} className="btn-secondary h-11 rounded-xl px-5 text-sm">Vazgeç</button>
        <Submit ok={ok} name={name} />
      </div>
    </form>
  );
}

/** Pasife al / Aktif yap: önce açılan kutu + işaret + son onay (Serkan 2026-12-11: yanlışlıkla olmasın). */
export function StatusButton({ action, name, toPassive }: { action: () => Promise<void>; name: string; toPassive: boolean }) {
  const [open, setOpen] = useState(false);
  const [ok, setOk] = useState(false);
  const verb = toPassive ? "Pasife al" : "Aktif yap";
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="btn-secondary h-9 rounded-lg px-4 text-sm">{verb}</button>;
  return (
    <form action={action} className="w-full rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 sm:max-w-md">
      <p className="font-bold text-amber-900">{name} {toPassive ? "pasife alınsın mı?" : "tekrar aktif yapılsın mı?"}</p>
      {toPassive && <p className="mt-1 text-sm text-slate-700">Pasif sporcu aidat listelerine girmez ve veli portalında görünmez.</p>}
      <label className="mt-3 flex items-center gap-2 rounded-lg bg-white p-2 text-sm font-semibold ring-1 ring-amber-200">
        <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} className="h-5 w-5" />
        Eminim
      </label>
      <div className="mt-3 flex gap-3">
        <button type="button" onClick={() => { setOpen(false); setOk(false); }} className="btn-secondary h-10 rounded-xl px-4 text-sm">Vazgeç</button>
        <button disabled={!ok} className="h-10 flex-1 rounded-xl bg-amber-600 text-sm font-semibold text-white disabled:opacity-40"
          onClick={(e) => { if (!window.confirm(`${name}: ${verb}. Son kez onaylıyor musunuz?`)) e.preventDefault(); }}>Evet, {verb.toLowerCase()}</button>
      </div>
    </form>
  );
}
