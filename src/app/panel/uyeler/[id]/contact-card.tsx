/** İletişim satırı (Serkan 2026-12-11: kompakt liste). */
export function ContactCard({ title, name, phone, email }: { title: string; name?: string | null; phone?: string | null; email?: string | null }) {
  const digits = (phone ?? "").replace(/\D/g, "");
  const wa = digits.length === 10 ? `90${digits}` : digits.length === 11 && digits.startsWith("0") ? `9${digits}` : digits;
  if (!name && !phone && !email) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5 text-sm">
      <span className="w-28 shrink-0 text-xs font-bold uppercase tracking-wide text-sky-800">{title}</span>
      <span className="min-w-[9rem] font-semibold text-slate-900">{name || "—"}</span>
      {phone && <span className="font-mono text-slate-800">{phone}</span>}
      {phone && <a href={`tel:${phone}`} className="rounded-md bg-sky-600 px-2 py-0.5 text-xs font-semibold text-white">📞 Ara</a>}
      {phone && wa && <a href={`https://wa.me/${wa}`} target="_blank" className="rounded-md bg-emerald-600 px-2 py-0.5 text-xs font-semibold text-white">WhatsApp</a>}
      {email && <a href={`mailto:${email}`} className="truncate text-xs text-brand-700 underline">{email}</a>}
    </div>
  );
}
