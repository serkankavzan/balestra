import type { Metadata } from "next";
import { cityColor } from "@/lib/branch-color";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser, STAFF_ROLES } from "@/lib/auth";
import { isOverdue } from "@/lib/billing";
import { fmtDate } from "@/components/format";
import { createMember } from "../actions";

export const metadata: Metadata = { title: "Üyeler" };

export default async function MembersPage({ searchParams }: PageProps<"/panel/uyeler">) {
  const user = await requireUser(STAFF_ROLES);
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const branchId = typeof sp.sube === "string" ? sp.sube : "";

  const [members, branches, groups] = await Promise.all([
    db.member.findMany({
      where: {
        clubId: user.clubId,
        ...(branchId ? { branchId } : {}),
        ...(q
          ? {
              OR: [
                { firstName: { contains: q, mode: "insensitive" } },
                { lastName: { contains: q, mode: "insensitive" } },
                { guardians: { some: { user: { name: { contains: q, mode: "insensitive" } } } } },
              ],
            }
          : {}),
      },
      include: {
        branch: true,
        group: true,
        invoices: { where: { status: "OPEN" }, select: { status: true, dueDate: true } },
      },
      orderBy: [{ status: "asc" }, { firstName: "asc" }],
    }),
    db.branch.findMany({ where: { clubId: user.clubId }, orderBy: { name: "asc" } }),
    db.trainingGroup.findMany({ where: { clubId: user.clubId }, include: { branch: true }, orderBy: { name: "asc" } }),
  ]);
  const today = new Date();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Üyeler <span className="text-base font-normal text-slate-500">({members.length})</span></h1>
        <form className="flex gap-2">
          <input className="input w-56" name="q" placeholder="Üye veya veli ara…" defaultValue={q} />
          <select className="input w-40" name="sube" defaultValue={branchId}>
            <option value="">Tüm şubeler</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <button className="btn-secondary">Ara</button>
        </form>
      </div>

      {sp.borc === "ekle" && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <b>Borç eklemek için:</b> listeden sporcunun adına tıkla. Açılan sayfadaki <b>Borç Ekle</b> bölümünden
          Aidat, Harcırah, Özel Ders, Kıyafet veya Ekipman tuşuna bas.
        </div>
      )}

      {sp.veli === "sifre" && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <b>Veli şifresi vermek için:</b> listeden sporcunun adına tıkla. Açılan sayfada velinin yanındaki
          <b> “Giriş şifresi oluştur”</b> düğmesine bas ve çıkan şifreyi veliye ilet.
        </div>
      )}

      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr><th>Üye</th><th>Şube</th><th>Grup</th><th>Durum</th><th>Başlangıç</th><th>Borç</th></tr>
          </thead>
          <tbody>
            {members.map((m) => {
              const late = m.invoices.filter((i) => isOverdue(i, today)).length;
              return (
                <tr key={m.id} className="hover:bg-slate-50">
                  <td><Link href={`/panel/uyeler/${m.id}`} className="font-medium text-brand-600">{m.firstName} {m.lastName}</Link></td>
                  <td className={`font-medium ${cityColor(m.branch.name).text}`}>{m.branch.name}</td>
                  <td>{m.group ? <span className={`rounded-full px-2.5 py-0.5 text-sm font-medium ${cityColor(m.branch.name).soft}`}>{m.group.name}</span> : "-"}</td>
                  <td>{m.leftAt ? <span className="badge bg-red-100 text-red-800">Ayrıldı</span> : m.status === "ACTIVE" ? <span className="badge bg-emerald-100 text-emerald-800">Aktif</span> : <span className="badge bg-slate-100 text-slate-600">Pasif</span>}</td>
                  <td>{fmtDate(m.startDate)}</td>
                  <td>{late ? <span className="badge bg-red-100 text-red-800">{late} gecikmiş</span> : m.invoices.length ? <span className="badge bg-amber-100 text-amber-800">{m.invoices.length} açık</span> : "-"}</td>
                </tr>
              );
            })}
            {members.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-slate-500">Üye bulunamadı.</td></tr>}
          </tbody>
        </table>
      </div>

      <section id="yeni-uye" className="card scroll-mt-24">
        <h2 className="mb-4 font-semibold">Yeni üye</h2>
        <form action={createMember} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div><label className="label">Ad *</label><input className="input" name="firstName" required /></div>
          <div><label className="label">Soyad *</label><input className="input" name="lastName" required /></div>
          <div><label className="label">Doğum tarihi</label><input className="input" name="birthDate" type="date" /></div>
          <div><label className="label">Telefon</label><input className="input" name="phone" type="tel" /></div>
          <div>
            <label className="label">Şube *</label>
            <select className="input" name="branchId" required>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Antrenman grubu</label>
            <select className="input" name="groupId">
              <option value="">Seçilmedi</option>
              {groups.map((g) => <option key={g.id} value={g.id}>{g.name} ({g.branch.name})</option>)}
            </select>
          </div>
          <div><label className="label">Başlangıç *</label><input className="input" name="startDate" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} /></div>
          <div className="flex items-end"><button className="btn-primary w-full">Üyeyi kaydet</button></div>
        </form>
      </section>
    </div>
  );
}
