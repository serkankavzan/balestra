"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";

/** Yoklama kaydet tuşu: basınca "Kaydediliyor…", bitince yeşil "✓ Kaydedildi"; değişiklik yapılınca tekrar normale döner. */
export function AttendanceSaveButton({ saved }: { saved: string | null }) {
  const { pending } = useFormStatus();
  const ref = useRef<HTMLButtonElement>(null);
  const [dirty, setDirty] = useState(false);
  const [toast, setToast] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setToast(false), 4000);
    return () => clearTimeout(t);
  }, [saved]);
  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const onChange = () => setDirty(true);
    form.addEventListener("change", onChange);
    return () => form.removeEventListener("change", onChange);
  }, []);
  const done = saved !== null && !dirty && !pending;
  return (
    <>
      {done && toast && (
        <div role="status" className="fixed inset-x-4 top-20 z-50 mx-auto max-w-md rounded-2xl bg-emerald-600 p-4 text-center text-lg font-bold text-white shadow-2xl">
          ✓ Yoklama kaydedildi · {saved} sporcu geldi
        </div>
      )}
      <button ref={ref} disabled={pending}
        className={`sticky bottom-4 flex h-16 w-full items-center justify-center gap-3 rounded-2xl text-xl font-bold text-white shadow-lg transition active:scale-[0.97] ${done ? "bg-emerald-600" : "bg-brand-600"} ${pending ? "opacity-80" : ""}`}>
        {pending && <span className="h-6 w-6 animate-spin rounded-full border-4 border-white/40 border-t-white" />}
        {pending ? "Kaydediliyor…" : done ? "✓ Kaydedildi" : "Yoklamayı Kaydet"}
      </button>
    </>
  );
}
