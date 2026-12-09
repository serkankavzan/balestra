"use client";

import { useActionState, useState } from "react";
import { uploadItemImage, type ImageState } from "../../actions";
import { shrinkImage as shrink } from "@/lib/shrink-image";

export function ImageUpload({ itemId, hasImage }: { itemId: string; hasImage: boolean }) {
  const [state, action, pending] = useActionState<ImageState, FormData>(uploadItemImage.bind(null, itemId), {});
  const [busy, setBusy] = useState(false);
  return (
    <form
      action={async (fd) => {
        const f = fd.get("image");
        if (f instanceof File && f.size > 0) {
          setBusy(true);
          fd.set("image", await shrink(f));
          setBusy(false);
        }
        action(fd);
      }}
      className="space-y-3"
    >
      <label className="flex h-16 cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-brand-600 bg-brand-50 text-lg font-semibold text-brand-700">
        📷 {hasImage ? "Görseli Değiştir" : "Görsel Seç"}
        <input type="file" name="image" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Görsel"
          onChange={(e) => e.currentTarget.form?.requestSubmit()} />
      </label>
      {(pending || busy) && <p className="text-sm text-slate-500">Yükleniyor…</p>}
      {state.error && <p className="text-sm text-red-700">{state.error}</p>}
      {state.ok && <p className="text-sm text-emerald-700">✓ {state.ok}</p>}
    </form>
  );
}
