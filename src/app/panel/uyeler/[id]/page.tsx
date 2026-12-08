import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser, STAFF_ROLES } from "@/lib/auth";
import { fmtDate, InvoiceStatusBadge, money } from "@/components/format";
import { cancelInvoice, createInvoice, markInvoicesPaid, setMemberFee, setMemberStatus, undoMemberLeft } from "../../actions";
import { LeftButton } from "./left-button";
import { GuardianForm } from "./guardian-form";
import { ResetPasswordButton } from "./reset-password";

export default async function MemberPage({ params }: PageProps<"/panel/uyeler/[id]">) {
  const user = await requireUser(STAFF_ROLES);
  const { id } = await params;
  const member = await db.member.findFirst({
    where: { id, clubId: user.clubId },
    include: {
      branch: true,
      group: true,
      guardians: { include: { user: true } },
      invoices: { orderBy: { dueDate: "desc" } },
    },
  });
  if (!member) notFound();
  const open = member.invoices.filter((i) => i.status === "OPEN");
  const back = `/panel/uyeler/${member.id}`;
  const now = new Date();
  const thisMonthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0));
  const futureOpen = open.filter((i) => i.dueDate > thisMonthEnd).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{member.firstName} {member.lastName}</h1>
          <p className="text-sm text-slate-500">
            {member.branch.name} · {member.group?.name ?? "Grup yok"} · {fmtDate(member.startDate)} başlangıç
            {member.birthDate && <> · Doğum {fmtDate(member.birthDate)}</>}
          </p>
          <p className="text-sm text-slate-500">
            {[member.memberGroup, member.school, member.phone, member.email].filter(Boolean).join(" · ")}
          </p>
          {(member.motherName || member.fatherName) && (
            <p className="text-sm text-slate-500">
              {member.motherName && <>Anne: {member.motherName}{member.motherPhone && ` (${member.motherPhone})`} </>}
              {member.fatherName && <>Baba: {member.fatherName}{member.fatherPhone && ` (${member.fatherPhone})`}</>}
            </p>
          )}
        </div>
        {member.leftAt ? null : (
          <div className="flex flex-wrap items-start gap-3">
            <LeftButton memberId={member.id} name={`${member.firstName} ${member.lastName}`}
              guardianCount={member.guardians.length} futureCount={futureOpen} />
            <form action={setMemberStatus.bind(null, member.id, member.status === "ACTIVE" ? "PASSIVE" : "ACTIVE")}>
              <button className="btn-secondary h-12 rounded-xl">{member.status === "ACTIVE" ? "Pasife al" : "Aktif yap"}</button>
            </form>
          </div>
        )}
      </div>

      {member.leftAt && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-slate-300 bg-slate-100 p-5">
          <div>
            <p className="text-lg font-bold">Bu sporcu {fmtDate(member.leftAt)} tarihinde kulüpten ayrıldı.</p>
            <p className="text-sm text-slate-600">
              Veli portalında görünmüyor.{member.leftNote && <> Not: {member.leftNote}</>}
            </p>
          </div>
          <form action={undoMemberLeft.bind(null, member.id)}>
            <button className="btn-secondary h-12 rounded-xl px-5">Geri al (tekrar aktif yap)</button>
          </form>
        </div>
      )}

      <form action={setMemberFee} className="card flex flex-wrap items-end gap-3">
        <input type="hidden" name="memberId" value={member.id} />
        <div>
          <label className="label">Aylık aidat (TL)</label>
          <input className="input w-40" name="monthlyFee" inputMode="decimal" defaultValue={member.monthlyFee?.toString() ?? ""} placeholder={member.group ? member.group.monthlyFee.toString() : ""} />
        </div>
        <p className="flex-1 text-xs text-slate-500">Boş bırakılırsa grubun aidatı ({member.group ? money(member.group.monthlyFee) : "grup yok"}) uygulanır.</p>
        <button className="btn-secondary">Kaydet</button>
      </form>

      <section className="card">
        <h2 className="mb-3 font-semibold">Borç ve ödemeler</h2>
        <form action={markInvoicesPaid}>
          <input type="hidden" name="back" value={back} />
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th></th><th>Tür</th><th>Açıklama</th><th>Tutar</th><th>Son gün</th><th>Durum</th><th></th></tr></thead>
              <tbody>
                {member.invoices.map((i) => (
                  <tr key={i.id}>
                    <td>{i.status === "OPEN" && <input type="checkbox" name="invoiceId" value={i.id} aria-label="Seç" />}</td>
                    <td>{i.type}</td>
                    <td>{i.description ?? "-"}</td>
                    <td className="font-medium">{money(i.amount)}</td>
                    <td>{fmtDate(i.dueDate)}</td>
                    <td><InvoiceStatusBadge invoice={i} />{i.paidAt && <span className="ml-2 text-xs text-slate-500">{fmtDate(i.paidAt)}</span>}</td>
                    <td>{i.status === "OPEN" && <button formAction={cancelInvoice.bind(null, i.id)} className="text-xs text-slate-500 hover:text-accent-500">İptal</button>}</td>
                  </tr>
                ))}
                {member.invoices.length === 0 && <tr><td colSpan={7} className="py-4 text-center text-slate-500">Kayıt yok.</td></tr>}
              </tbody>
            </table>
          </div>
          {open.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-sm text-slate-600">Seçilenleri ödendi işaretle:</span>
              <button name="method" value="CASH" className="btn-secondary">Nakit</button>
              <button name="method" value="TRANSFER" className="btn-secondary">Havale/EFT</button>
            </div>
          )}
        </form>

        <form action={createInvoice} className="mt-6 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-5">
          <input type="hidden" name="memberId" value={member.id} />
          <div>
            <label className="label">Tür</label>
            <select className="input" name="type" defaultValue="AİDAT">
              <option>AİDAT</option><option>ÖZEL DERS</option><option>MALZEME</option><option>MÜSABAKA</option><option>DİĞER</option>
            </select>
          </div>
          <div className="sm:col-span-2"><label className="label">Açıklama</label><input className="input" name="description" /></div>
          <div><label className="label">Tutar (TL)</label><input className="input" name="amount" inputMode="decimal" required placeholder="7.500,00" /></div>
          <div><label className="label">Son ödeme</label><input className="input" name="dueDate" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} /></div>
          <div className="sm:col-span-5"><button className="btn-primary">Borç ekle</button></div>
        </form>
      </section>

      <section className="card">
        <h2 className="mb-3 font-semibold">Veliler</h2>
        {member.guardians.length === 0 ? (
          <p className="mb-4 text-sm text-slate-500">Veli eklenmemiş. Veli eklenince uygulamaya girip ödeme yapabilir.</p>
        ) : (
          <ul className="mb-4 divide-y divide-slate-100 text-sm">
            {member.guardians.map((g) => (
              <li key={g.userId} className="py-2">
                <span className="font-medium">{g.user.name}</span> <span className="text-slate-500">({g.relation})</span>
                <span className="block text-slate-500">{g.user.email}{g.user.phone && ` · ${g.user.phone}`}</span>
                <ResetPasswordButton parentId={g.userId} hasPassword={Boolean(g.user.passwordHash)} />
              </li>
            ))}
          </ul>
        )}
        <GuardianForm memberId={member.id} />
      </section>
    </div>
  );
}
