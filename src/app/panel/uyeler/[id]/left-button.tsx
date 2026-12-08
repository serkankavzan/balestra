"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { markMemberLeft } from "../../actions";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} className="btn-danger h-12 flex-1 rounded-xl text-base">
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
  const today = new Date().toISOString().slice(0, 10);

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-danger h-12 rounded-xl px-6 text-base">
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
      <div className="mt-4 flex gap-3">
        <button type="button" onClick={() => setOpen(false)} className="btn-secondary h-12 rounded-xl px-5 text-base">Vazgeç</button>
        <Submit />
      </div>
    </form>
  );
}
