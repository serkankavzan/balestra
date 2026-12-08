"use client";

import { useActionState } from "react";
import { resetParentPassword, type ResetState } from "../../actions";

export function ResetPasswordButton({ parentId, hasPassword }: { parentId: string; hasPassword: boolean }) {
  const [state, action, pending] = useActionState<ResetState, FormData>(resetParentPassword, {});
  return (
    <form action={action} className="mt-1">
      <input type="hidden" name="parentId" value={parentId} />
      {state.password ? (
        <div className="rounded-lg bg-emerald-50 p-2 text-xs text-emerald-900">
          Veliye iletin (bir daha gösterilmez): <span className="font-mono">{state.email} / {state.password}</span>
        </div>
      ) : (
        <button className="text-xs font-medium text-brand-600 hover:underline" disabled={pending}>
          {pending ? "Oluşturuluyor…" : hasPassword ? "Yeni şifre oluştur" : "Giriş şifresi oluştur (henüz yok)"}
        </button>
      )}
      {state.error && <p className="text-xs text-accent-500">{state.error}</p>}
    </form>
  );
}
