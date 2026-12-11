"use client";

import { useActionState, useState } from "react";
import { uploadMemberPhoto, type ImageState } from "../../actions";
import { shrinkImage } from "@/lib/shrink-image";

export function MemberPhotoUpload({ memberId, hasPhoto }: { memberId: string; hasPhoto: boolean }) {
  const [state, action, pending] = useActionState<ImageState, FormData>(uploadMemberPhoto.bind(null, memberId), {});
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="w-full"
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
      <label className="flex h-7 w-full cursor-pointer items-center justify-center gap-1 rounded-md bg-white text-[11px] font-semibold text-brand-700 ring-1 ring-slate-300 hover:bg-brand-50">
        📷 {pending || busy ? "Yükleniyor…" : hasPhoto ? "Değiştir" : "Fotoğraf yükle"}
        <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Sporcu fotoğrafı"
          onChange={(e) => e.currentTarget.form?.requestSubmit()} />
      </label>
      {state.error && <p className="mt-0.5 text-[10px] text-red-700">{state.error}</p>}
    </form>
  );
}
