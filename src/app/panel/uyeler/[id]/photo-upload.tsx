"use client";

import { useActionState, useState } from "react";
import { uploadMemberPhoto, type ImageState } from "../../actions";
import { shrinkImage } from "@/lib/shrink-image";

export function MemberPhotoUpload({ memberId, hasPhoto }: { memberId: string; hasPhoto: boolean }) {
  const [state, action, pending] = useActionState<ImageState, FormData>(uploadMemberPhoto.bind(null, memberId), {});
  const [busy, setBusy] = useState(false);
  return (
    <form
      action={async (fd) => {
        const f = fd.get("photo");
        if (f instanceof File && f.size > 0) {
          setBusy(true);
          fd.set("photo", await shrinkImage(f, 600));
          setBusy(false);
        }
        action(fd);
      }}
    >
      <label className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-xl bg-white px-3 text-sm font-semibold text-brand-700 ring-1 ring-slate-300">
        📷 {pending || busy ? "Yükleniyor…" : hasPhoto ? "Fotoğrafı değiştir" : "Fotoğraf yükle"}
        <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Sporcu fotoğrafı"
          onChange={(e) => e.currentTarget.form?.requestSubmit()} />
      </label>
      {state.error && <p className="text-sm text-red-700">{state.error}</p>}
      {state.ok && <p className="text-sm text-emerald-700">✓ {state.ok}</p>}
    </form>
  );
}
