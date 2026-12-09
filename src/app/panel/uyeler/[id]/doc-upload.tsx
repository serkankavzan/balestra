"use client";

import { useActionState } from "react";
import { uploadDocument, type DocState } from "../../actions";
import { DOC_KINDS } from "@/lib/profile";
import { shrinkImage } from "@/lib/shrink-image";

export function DocUpload({ memberId }: { memberId: string }) {
  const [state, action, pending] = useActionState<DocState, FormData>(uploadDocument, {});
  return (
    <form action={async (fd) => { const f = fd.get("file"); if (f instanceof File && f.size > 0) fd.set("file", await shrinkImage(f, 2000, 0.85)); action(fd); }} className="space-y-3 rounded-2xl bg-slate-50 p-4">
      <input type="hidden" name="memberId" value={memberId} />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {DOC_KINDS.map((k, i) => (
          <label key={k.key} className="flex h-12 cursor-pointer items-center justify-center rounded-xl border-2 border-slate-200 bg-white font-semibold text-slate-600 has-checked:border-brand-600 has-checked:bg-brand-600 has-checked:text-white">
            <input type="radio" name="kind" value={k.key} defaultChecked={i === 0} className="sr-only" />
            {k.label}
          </label>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <input name="title" placeholder="Başlık (örn. 2026-2027 Sporcu Sözleşmesi)" className="input h-11" />
        <input name="file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" required className="input h-11 py-2" aria-label="Dosya veya fotoğraf" />
      </div>
      {state.error && <p className="text-sm text-red-700">{state.error}</p>}
      {state.ok && <p className="text-sm text-emerald-700">✓ {state.ok}</p>}
      <button disabled={pending} className="btn-primary h-12 w-full rounded-xl text-base">{pending ? "Yükleniyor…" : "Belgeyi Yükle"}</button>
    </form>
  );
}
