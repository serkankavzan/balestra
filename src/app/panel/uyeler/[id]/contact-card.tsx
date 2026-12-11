import { clearMemberContact } from "../../actions";
import { ConfirmButton } from "../../faturalar/confirm-button";

/** İletişim satırı (Serkan 2026-12-11): tek satır, her satırda aynı genişlikte hizalı sütunlar. */
export const CONTACT_GRID = "grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1 md:grid-cols-[8.5rem_14rem_10rem_11rem_minmax(0,1fr)_6rem]";

export function ContactCard({ title, name, phone, email, editHref = "#bilgiler", del }: { title: string; name?: string | null; phone?: string | null; email?: string | null; editHref?: string; del?: { memberId: string; kind: string } }) {
  const digits = (phone ?? "").replace(/\D/g, "");
  const wa = digits.length === 10 ? `90${digits}` : digits.length === 11 && digits.startsWith("0") ? `9${digits}` : digits;
  if (!name && !phone && !email) return null;
  return (
    <div className={`${CONTACT_GRID} px-3 py-1.5 text-sm`}>
      <span className="truncate whitespace-nowrap text-[11px] font-bold uppercase tracking-wide text-sky-800" title={title}>{title}</span>
      <span className="truncate whitespace-nowrap font-semibold text-slate-900" title={name ?? ""}>{name || "—"}</span>
      <span className="whitespace-nowrap font-mono text-slate-800">{phone || <span className="font-sans text-slate-400">—</span>}</span>
      <span className="flex gap-1.5">
        {phone && <a href={`tel:${phone}`} className="rounded-md bg-sky-600 px-2 py-0.5 text-xs font-semibold text-white">📞 Ara</a>}
        {phone && wa && <a href={`https://wa.me/${wa}`} target="_blank" className="rounded-md bg-emerald-600 px-2 py-0.5 text-xs font-semibold text-white">WhatsApp</a>}
      </span>
      <span className="truncate whitespace-nowrap text-xs">{email && <a href={`mailto:${email}`} className="text-brand-700 underline">{email}</a>}</span>
      <RowTools editHref={editHref} del={del} what={`${title} bilgileri`} />
    </div>
  );
}

/** Adres satırı: ev 🏠 / iş 🏢 belirgin ikonla. */
export function AddressRow({ kind, text, memberId }: { kind: "ev" | "is"; text: string; memberId: string }) {
  return (
    <div className={`${CONTACT_GRID} px-3 py-1.5 text-sm`}>
      <span className={`inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-bold uppercase ${kind === "ev" ? "bg-amber-100 text-amber-900" : "bg-indigo-100 text-indigo-900"}`}>
        <span className="text-base leading-none">{kind === "ev" ? "🏠" : "🏢"}</span>{kind === "ev" ? "Ev adresi" : "İş adresi"}
      </span>
      <span className="text-slate-900 md:col-span-4">{text}</span>
      <RowTools editHref="#bilgiler" del={{ memberId, kind }} what={kind === "ev" ? "Ev adresi" : "İş adresi"} />
    </div>
  );
}

function RowTools({ editHref, del, what }: { editHref?: string; del?: { memberId: string; kind: string }; what: string }) {
  return (
    <span className="flex justify-end gap-1">
      {editHref && <a href={editHref} title="Düzenle" className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs ring-1 ring-slate-300 hover:bg-slate-200">✏️</a>}
      {del && (
        <form action={clearMemberContact.bind(null, del.memberId, del.kind)}>
          <ConfirmButton confirm={`${what} silinsin mi? Bu satırdaki ad/telefon/adres temizlenir.`} title="Sil" className="rounded-md bg-rose-50 px-1.5 py-0.5 text-xs ring-1 ring-rose-200 hover:bg-rose-100">🗑</ConfirmButton>
        </form>
      )}
    </span>
  );
}
