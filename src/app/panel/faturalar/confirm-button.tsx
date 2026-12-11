"use client";

/** Basınca onay soran gönder düğmesi (geri alınamaz/önemli işlemler için). */
export function ConfirmButton({ children, confirm, className, name, value, title, ...rest }: { children: React.ReactNode; confirm: string; className?: string; name?: string; value?: string; title?: string; "aria-label"?: string }) {
  return (
    <button name={name} value={value} className={className} title={title} aria-label={rest["aria-label"]} onClick={(e) => { if (!window.confirm(confirm)) e.preventDefault(); }}>
      {children}
    </button>
  );
}
