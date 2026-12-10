"use client";

import { useFormStatus } from "react-dom";

/** Gönderilirken "Kaydediliyor…" gösteren ve çift basmayı engelleyen buton. */
export function SubmitButton({ children, pendingText = "Kaydediliyor…", className }: { children: React.ReactNode; pendingText?: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} className={`${className ?? ""} ${pending ? "opacity-70" : ""}`}>
      {pending ? pendingText : children}
    </button>
  );
}
