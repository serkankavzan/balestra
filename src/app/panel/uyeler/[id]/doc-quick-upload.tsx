"use client";

import { useActionState, useRef } from "react";
import { uploadDocument, type DocState } from "../../actions";
import { shrinkImage } from "@/lib/shrink-image";

/** Belge satırındaki tek düğme: dosya seçilince hemen yüklenir (yönetici için sade görünüm, Serkan 2026-12-11). */
export function DocQuickUpload({ memberId, kind, has }: { memberId: string; kind: string; has: boolean }) {
  const [state, action, pending] = useActionState<DocState, FormData>(uploadDocument, {});
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} action={async (fd) => { const f = fd.get("file"); if (f instanceof File && f.size > 0) fd.set("file", await shrinkImage(f, 2000, 0.85)); action(fd); }} className="flex items-center gap-2">
      <input type="hidden" name="memberId" value={memberId} />
      <input type="hidden" name="kind" value={kind} />
      <label className={`inline-flex h-10 cursor-pointer items-center rounded-xl px-4 text-sm font-semibold ${has ? "bg-white text-slate-700 ring-1 ring-slate-300" : "bg-brand-600 text-white"}`}>
        {pending ? "Yükleniyor…" : has ? "🔁 Yeni yükle" : "📤 Yükle"}
        <input name="file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" onChange={() => form.current?.requestSubmit()} />
      </label>
      {state.error && <span className="text-xs text-red-700">{state.error}</span>}
    </form>
  );
}
