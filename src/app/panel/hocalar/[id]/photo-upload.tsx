"use client";

import { useActionState, useState } from "react";
import { uploadCoachPhoto, type PhotoState } from "../../ozel-ders/actions";
import { shrinkImage } from "@/lib/shrink-image";

export function CoachPhotoUpload({ coachId, hasPhoto }: { coachId: string; hasPhoto: boolean }) {
  const [state, action, pending] = useActionState<PhotoState, FormData>(uploadCoachPhoto.bind(null, coachId), {});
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
      className="space-y-2"
    >
      <label className="flex h-14 cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-violet-500 bg-violet-50 text-lg font-semibold text-violet-700">
        📷 {hasPhoto ? "Fotoğrafı Değiştir" : "Profil Fotoğrafı Yükle"}
        <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Profil fotoğrafı"
          onChange={(e) => e.currentTarget.form?.requestSubmit()} />
      </label>
      {(pending || busy) && <p className="text-sm text-slate-500">Yükleniyor…</p>}
      {state.error && <p className="text-sm text-red-700">{state.error}</p>}
      {state.ok && <p className="text-sm text-emerald-700">✓ {state.ok}</p>}
    </form>
  );
}
