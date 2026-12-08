"use client";

import { useActionState, useState } from "react";
import { addEvent, type EventState } from "../actions";
import { EVENT_KINDS, SERIES } from "@/lib/events";

export function EventForm({ branches }: { branches: { id: string; name: string }[] }) {
  const [kind, setKind] = useState<string>("MUSABAKA");
  const [state, action, pending] = useActionState<EventState, FormData>(addEvent, {});
  return (
    <form action={action} className="card space-y-4">
      <h2 className="text-lg font-semibold">Takvime Ekle</h2>
      <input type="hidden" name="kind" value={kind} />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {EVENT_KINDS.filter((k) => k.key !== "OZEL_DERS").map((k) => (
          <button key={k.key} type="button" onClick={() => setKind(k.key)}
            className={`h-14 rounded-2xl text-base font-semibold text-white transition ${k.color} ${kind === k.key ? "ring-4 ring-offset-2 ring-brand-100" : "opacity-50"}`}>
            {k.label}
          </button>
        ))}
      </div>
      {kind === "MUSABAKA" && (
        <div className="grid grid-cols-2 gap-2">
          {[["ULUSAL", "Ulusal"], ["ULUSLARARASI", "Uluslararası"]].map(([v, l]) => (
            <label key={v} className="flex h-12 cursor-pointer items-center justify-center rounded-xl border-2 border-slate-200 font-semibold text-slate-600 has-checked:border-amber-500 has-checked:bg-amber-500 has-checked:text-white">
              <input type="radio" name="scope" value={v} defaultChecked={v === "ULUSAL"} className="sr-only" />{l}
            </label>
          ))}
          <div className="col-span-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {[{ key: "", label: "Diğer", color: "bg-orange-500" }, ...SERIES].map((s) => (
              <label key={s.key} className={`flex h-12 cursor-pointer items-center justify-center rounded-xl text-sm font-semibold text-white opacity-45 has-checked:opacity-100 has-checked:ring-4 has-checked:ring-offset-1 has-checked:ring-slate-300 ${s.color}`}>
                <input type="radio" name="series" value={s.key} defaultChecked={s.key === ""} className="sr-only" />{s.label}
              </label>
            ))}
          </div>
          <div className="col-span-2"><label className="label">Kategori</label><input name="ageGroup" className="input h-12 text-base" placeholder="Örn. U10 · U12 · U14" /></div>
          <p className="col-span-2 text-xs text-slate-500">Müsabakalar tüm velilere görünür; veliler “Gideceğim” diyebilir.</p>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="sm:col-span-2"><label className="label">Başlık *</label><input name="title" required className="input h-12 text-base" placeholder="Örn. Türkiye Şampiyonası" /></div>
        <div><label className="label">Tarih *</label><input name="date" type="date" required className="input h-12 text-base" /></div>
        <div><label className="label">Saat</label><input name="time" type="time" className="input h-12 text-base" /></div>
        {kind === "MUSABAKA" ? (
          <div><label className="label">Bitiş günü (çok günlüyse)</label><input name="endDate" type="date" className="input h-12 text-base" /></div>
        ) : (
        <div>
          <label className="label">Şube</label>
          <select name="branchId" className="input h-12 text-base">
            <option value="">Tüm şubeler</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
        )}
        <div><label className="label">Yer</label><input name="location" className="input h-12 text-base" /></div>
        <div className="sm:col-span-2"><label className="label">Not</label><input name="note" className="input h-12 text-base" /></div>
      </div>
      {state.error && <p className="text-sm font-medium text-accent-500">{state.error}</p>}
      {state.ok && <p className="text-sm font-medium text-emerald-700">{state.ok}</p>}
      <button disabled={pending} className="btn-primary h-14 w-full rounded-2xl text-lg">{pending ? "Ekleniyor…" : "Takvime Ekle"}</button>
    </form>
  );
}
