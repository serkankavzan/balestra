import type { Metadata } from "next";
import { cityColor } from "@/lib/branch-color";
import Link from "next/link";
import { db } from "@/lib/db";
import { PANEL_ROLES, requireUser, trainerScope } from "@/lib/auth";
import { isOverdue } from "@/lib/billing";
import { fmtDate } from "@/components/format";
import { createMember } from "../actions";

export const metadata: Metadata = { title: "Üyeler" };

const SORTS = [
  { key: "ad", label: "Üye" },
  { key: "sube", label: "Şube" },
  { key: "grup", label: "Grup" },
  { key: "durum", label: "Durum" },
  { key: "baslangic", label: "Kulübe başlama" },
  { key: "borc", label: "Borç" },
] as const;
type SortKey = (typeof SORTS)[number]["key"];

export default async function MembersPage({ searchParams }: PageProps<"/panel/uyeler">) {
  const user = await requireUser(PANEL_ROLES);
  const scope = await trainerScope(user);
  const isStaff = !scope;
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const branchId = scope ? scope.branchId ?? "" : typeof sp.sube === "string" ? sp.sube : "";
  const sortKey = (typeof sp.sirala === "string" && SORTS.some((x) => x.key === sp.sirala) ? sp.sirala : "ad") as SortKey;
  const desc = sp.yon === "azalan";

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
    db.branch.findMany({ where: { clubId: user.clubId, ...(scope?.branchId ? { id: scope.branchId } : {}) }, orderBy: { name: "asc" } }),
    db.trainingGroup.findMany({ where: { clubId: user.clubId }, include: { branch: true }, orderBy: { name: "asc" } }),
  ]);
  const today = new Date();
  const lateOf = (m: (typeof members)[number]) => m.invoices.filter((i) => isOverdue(i, today)).length;
  const statusRank = (m: (typeof members)[number]) => (m.leftAt ? 2 : m.status === "ACTIVE" ? 0 : 1);
  const tr = (a: string, b: string) => a.localeCompare(b, "tr");
  const cmp: Record<SortKey, (a: (typeof members)[number], b: (typeof members)[number]) => number> = {
    ad: (a, b) => tr(`${a.firstName} ${a.lastName}`, `${b.firstName} ${b.lastName}`),
    sube: (a, b) => tr(a.branch.name, b.branch.name),
    grup: (a, b) => tr(a.group?.name ?? "~", b.group?.name ?? "~"),
    durum: (a, b) => statusRank(a) - statusRank(b),
    baslangic: (a, b) => a.startDate.getTime() - b.startDate.getTime(),
    borc: (a, b) => lateOf(a) - lateOf(b) || a.invoices.length - b.invoices.length,
  };
  members.sort((a, b) => (desc ? -1 : 1) * (cmp[sortKey](a, b) || cmp.ad(a, b)));
  const sortHref = (key: SortKey) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (isStaff && branchId) p.set("sube", branchId);
    p.set("sirala", key);
    if (key === sortKey && !desc) p.set("yon", "azalan");
    return `/panel/uyeler?${p.toString()}`;
  };
  const cols = SORTS.filter((c) => isStaff || c.key !== "borc");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Üyeler <span className="text-base font-normal text-slate-500">({members.length})</span></h1>
        <form className="flex gap-2">
          <input className="input w-56" name="q" placeholder="Üye veya veli ara…" defaultValue={q} />
          {isStaff && (
            <select className="input w-40" name="sube" defaultValue={branchId}>
              <option value="">Tüm şubeler</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          )}
          <input type="hidden" name="sirala" value={sortKey} />
          {desc && <input type="hidden" name="yon" value="azalan" />}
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
            <tr>
              {cols.map((c) => (
                <th key={c.key}>
                  <a href={sortHref(c.key)} className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-slate-100 ${sortKey === c.key ? "bg-violet-100 text-violet-800" : ""}`}>
                    {c.label}<span className="text-xs">{sortKey === c.key ? (desc ? "▼" : "▲") : "↕"}</span>
                  </a>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {members.map((m) => {
              const late = lateOf(m);
              return (
                <tr key={m.id} className="hover:bg-slate-50">
                  <td>{isStaff ? <Link href={`/panel/uyeler/${m.id}`} className="font-medium text-brand-600">{m.firstName} {m.lastName}</Link> : <span className="font-medium">{m.firstName} {m.lastName}</span>}</td>
                  <td className={`font-medium ${cityColor(m.branch.name).text}`}>{m.branch.name}</td>
                  <td>{m.group ? <span className={`rounded-full px-2.5 py-0.5 text-sm font-medium ${cityColor(m.branch.name).soft}`}>{m.group.name}</span> : "-"}</td>
                  <td>{m.leftAt ? <span className="badge bg-red-100 text-red-800">Ayrıldı</span> : m.status === "ACTIVE" ? <span className="badge bg-emerald-100 text-emerald-800">Aktif</span> : <span className="badge bg-slate-100 text-slate-600">Pasif</span>}</td>
                  <td>{fmtDate(m.startDate)}</td>
                  {isStaff && <td>{late ? <span className="badge bg-red-100 text-red-800">{late} gecikmiş</span> : m.invoices.length ? <span className="badge bg-amber-100 text-amber-800">{m.invoices.length} açık</span> : "-"}</td>}
                </tr>
              );
            })}
            {members.length === 0 && <tr><td colSpan={cols.length} className="py-6 text-center text-slate-500">Üye bulunamadı.</td></tr>}
          </tbody>
        </table>
      </div>

      {isStaff && (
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
          <div><label className="label">Kulübe başlama tarihi *</label><input className="input" name="startDate" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} /></div>
          <div className="flex items-end"><button className="btn-primary w-full">Üyeyi kaydet</button></div>
        </form>
      </section>
      )}
    </div>
  );
}
