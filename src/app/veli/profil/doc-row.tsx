"use client";

import { useActionState, useRef } from "react";
import { uploadParentDoc, type ParentDocState } from "@/app/veli/actions";
import { shrinkImage } from "@/lib/shrink-image";

/** Profil'de istenen tek belge: durum (Yüklendi / Yüklenmedi) ve yükleme tuşu. Seçilen fotoğraf hemen yüklenir. */
export function ParentDocRow({ memberId, kind, label, hint, docId }: {
  memberId: string;
  kind: string;
  label: string;
  hint: string;
  docId: string | null;
}) {
  const [s, action, pending] = useActionState<ParentDocState, FormData>(uploadParentDoc.bind(null, memberId, kind), {});
  const form = useRef<HTMLFormElement>(null);
  const done = !!docId;
  return (
    <form ref={form} className="flex items-center gap-3 px-4 py-3"
      action={async (fd) => {
        const f = fd.get("file");
        if (f instanceof File && f.size > 0) fd.set("file", await shrinkImage(f, 1600, 0.85));
        action(fd);
      }}>
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-base ${done ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-600"}`}>
        {done ? "✓" : "!"}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-medium leading-tight">{label}</p>
        <p className={`text-xs font-semibold ${s.error ? "text-rose-600" : done ? "text-emerald-700" : "text-rose-600"}`}>
          {pending ? "Yükleniyor…" : s.error ? s.error : done ? "Yüklendi" : "Yüklenmedi"}
          {!pending && !s.error && <span className="font-normal text-slate-400"> · {hint}</span>}
        </p>
        {done && <a href={`/api/belge/${docId}`} target="_blank" className="text-xs text-brand-600 underline">Görüntüle</a>}
      </div>
      <label className={`flex h-10 shrink-0 cursor-pointer items-center gap-1 rounded-xl px-3 text-sm font-semibold ${done ? "bg-slate-100 text-slate-700" : "bg-brand-600 text-white"} ${pending ? "pointer-events-none opacity-50" : ""}`}>
        📷 {done ? "Değiştir" : "Yükle"}
        <input type="file" name="file" accept="image/*,application/pdf" className="sr-only"
          onChange={() => form.current?.requestSubmit()} />
      </label>
    </form>
  );
}
