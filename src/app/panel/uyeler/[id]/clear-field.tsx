"use client";

import { useRef } from "react";

/** Düzenle formunda alan + ✕ Temizle (Serkan 2026-12-11: yönetici her bilgiyi silebilsin; Kaydet'e basınca silinir). */
export function ClearField({ label, name, value, type = "text", required }: { label: string; name: string; value: string | null; type?: string; required?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div>
      <label className="label">{label}</label>
      <div className="relative">
        <input ref={ref} className="input h-9 pr-8 text-sm" name={name} type={type} defaultValue={value ?? ""} required={required} />
        {!required && (
          <button type="button" title="Temizle" aria-label={`${label} temizle`} onClick={() => { if (ref.current) { ref.current.value = ""; ref.current.focus(); } }}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded px-1 text-xs text-slate-400 hover:bg-rose-50 hover:text-rose-600">✕</button>
        )}
      </div>
    </div>
  );
}

/** #bilgiler adresine gelince katlanır Düzenle bölümünü açar. */
export function OpenOnHash({ id }: { id: string }) {
  return (
    <script dangerouslySetInnerHTML={{ __html: `(function(){function o(){if(location.hash==="#${id}"){var d=document.getElementById("${id}");if(d&&d.tagName==="DETAILS"){d.open=true;}}}o();addEventListener("hashchange",o);})();` }} />
  );
}
