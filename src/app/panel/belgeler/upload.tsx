"use client";

import { useActionState, useRef } from "react";
import { uploadClubTemplate, type TemplateState } from "./actions";

export function TemplateUpload({ kind, has }: { kind: string; has: boolean }) {
  const [s, action, pending] = useActionState<TemplateState, FormData>(uploadClubTemplate.bind(null, kind), {});
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} action={action} className="space-y-1">
      <label className={`inline-flex h-12 cursor-pointer items-center gap-2 rounded-xl px-4 font-semibold text-white ${pending ? "bg-slate-400" : "bg-brand-600"}`}>
        📤 {pending ? "Yükleniyor…" : has ? "Yeni dosyayla değiştir" : "Dosya yükle"}
        <input type="file" name="file" accept="application/pdf,image/*,.doc,.docx" className="sr-only" onChange={() => form.current?.requestSubmit()} />
      </label>
      {s.error && <p className="text-sm text-red-700">{s.error}</p>}
      {s.ok && <p className="text-sm text-emerald-700">✓ {s.ok}</p>}
    </form>
  );
}
