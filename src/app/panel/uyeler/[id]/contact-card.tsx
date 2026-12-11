/** İletişim kutusu: ad, telefon (Ara / WhatsApp), e-posta (Serkan 2026-12-11: sporcuya girince ilk bunlar görünsün). */
export function ContactCard({ title, name, phone, email }: { title: string; name?: string | null; phone?: string | null; email?: string | null }) {
  const digits = (phone ?? "").replace(/\D/g, "");
  const wa = digits.length === 10 ? `90${digits}` : digits.length === 11 && digits.startsWith("0") ? `9${digits}` : digits;
  return (
    <div className="space-y-2 rounded-xl bg-sky-50 p-3 ring-1 ring-sky-200">
      <p className="text-xs font-bold uppercase tracking-wide text-sky-700">{title}</p>
      <p className="font-semibold text-slate-900">{name || <span className="font-normal text-slate-400">Girilmemiş</span>}</p>
      {phone ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-slate-800">{phone}</span>
          <a href={`tel:${phone}`} className="rounded-lg bg-sky-600 px-3 py-1.5 text-sm font-semibold text-white">📞 Ara</a>
          {wa && <a href={`https://wa.me/${wa}`} target="_blank" className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white">💬 WhatsApp</a>}
        </div>
      ) : <p className="text-sm text-slate-400">Telefon yok</p>}
      {email && <a href={`mailto:${email}`} className="block truncate text-sm text-brand-700 underline">✉️ {email}</a>}
    </div>
  );
}
