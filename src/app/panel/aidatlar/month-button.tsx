"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { generateDuesFor } from "../actions";

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} className="h-14 w-full rounded-xl bg-white text-lg font-bold text-brand-700 active:scale-[0.98]">
      {pending ? "Yazılıyor…" : label}
    </button>
  );
}

/** Büyük "Ocak 2027 Aidatı" tuşu: ilk dokunuşta özet ve onay, ikincisinde herkese yazılır. */
export function MonthDuesButton({ period, title, count, total, billedCount, noContractFee }: {
  period: string; title: string; count: number; total: string; billedCount: number; noContractFee: number;
}) {
  const [ask, setAsk] = useState(false);
  const done = count === 0 && billedCount > 0;
  return (
    <div className={`flex min-h-36 flex-col justify-between gap-3 rounded-2xl p-5 text-white shadow-sm ${done ? "bg-emerald-600" : "bg-brand-600"}`}>
      <div>
        <b className="block text-2xl">{title} Aidatı</b>
        {done ? (
          <span className="text-white/90">✓ Yansıtıldı · {billedCount} sporcu</span>
        ) : (
          <span className="text-white/90">
            {count} sporcuya toplam {total}
            {billedCount > 0 && ` · ${billedCount} sporcuya zaten yazılmış`}
          </span>
        )}
      </div>
      {!done && count > 0 && (ask ? (
        <form action={generateDuesFor.bind(null, period)} className="space-y-2">
          <p className="text-sm text-white/90">
            Her sporcuya kendi sözleşme ücreti yazılacak.
            {noContractFee > 0 && ` ${noContractFee} sporcunun sözleşme ücreti girilmemiş, onlara grup ücreti yazılır.`}
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setAsk(false)} className="h-14 rounded-xl bg-white/20 px-4 font-semibold">Vazgeç</button>
            <Submit label={`Evet, ${count} sporcuya yansıt`} />
          </div>
        </form>
      ) : (
        <button onClick={() => setAsk(true)} className="h-14 w-full rounded-xl bg-white text-lg font-bold text-brand-700 active:scale-[0.98]">
          Herkese Yansıt
        </button>
      ))}
    </div>
  );
}
