import { NewMemberForm } from "./new-member-form";
import type { Metadata } from "next";
import { cityColor } from "@/lib/branch-color";
import Link from "next/link";
import { MemberAvatar } from "@/components/member-avatar";
import { matchesQuery } from "@/lib/search";
import { db } from "@/lib/db";
import { PANEL_ROLES, requireUser, trainerScope } from "@/lib/auth";
import { isOverdue } from "@/lib/billing";
import { fmtDate } from "@/components/format";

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
  // Antrenörler de tüm şubelerin sporcularını görür (Serkan 2026-12-10); finans sütunu yine gizli
  const branchId = typeof sp.sube === "string" ? sp.sube : "";
  const sortKey = (typeof sp.sirala === "string" && SORTS.some((x) => x.key === sp.sirala) ? sp.sirala : "ad") as SortKey;
  const desc = sp.yon === "azalan";

  const [members, branches, groups] = await Promise.all([
    db.member.findMany({
      where: {
        clubId: user.clubId,
        ...(branchId ? { branchId } : {}),
      },
      include: {
        branch: true,
        group: true,
        invoices: { where: { status: "OPEN" }, select: { status: true, dueDate: true } },
        guardians: { select: { user: { select: { name: true } } } },
      },
      orderBy: [{ status: "asc" }, { firstName: "asc" }],
    }),
    db.branch.findMany({ where: { clubId: user.clubId }, orderBy: { name: "asc" } }),
    db.trainingGroup.findMany({ where: { clubId: user.clubId }, include: { branch: true }, orderBy: { name: "asc" } }),
  ]);
  // Türkçe harf farkı yok sayılır, her kelime ayrı aranır (Serkan 2026-12-11: "rüzgar ayaz" bulunmuyordu)
  if (q) members.splice(0, members.length, ...members.filter((m) => matchesQuery(`${m.firstName} ${m.lastName} ${m.guardians.map((g) => g.user.name).join(" ")}`, q)));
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
    if (branchId) p.set("sube", branchId);
    p.set("sirala", key);
    if (key === sortKey && !desc) p.set("yon", "azalan");
    return `/panel/uyeler?${p.toString()}`;
  };
  const cols = SORTS.filter((c) => isStaff || c.key !== "borc");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{isStaff ? "Üyeler" : "Sporcular"} <span className="text-base font-normal text-slate-500">({members.length})</span></h1>
        <form className="flex gap-2">
          <input className="input w-56" name="q" placeholder="Üye veya veli ara…" defaultValue={q} />
          {(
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


      {!isStaff && (
        <ul className="space-y-2">
          {members.map((m) => (
            <li key={m.id}>
              <Link href={`/panel/uyeler/${m.id}`} className={`flex items-center gap-3 rounded-2xl bg-white p-3 shadow-sm ${cityColor(m.branch.name).tile}`}>
                <MemberAvatar member={m} size={52} branch={m.branch.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-bold text-slate-900">{m.firstName} {m.lastName}</p>
                  <p className="text-sm">{m.branch.name} · {m.group?.name ?? "Grup yok"}</p>
                </div>
                <span className="text-xl text-slate-400">›</span>
              </Link>
            </li>
          ))}
          {members.length === 0 && <li className="card text-center text-slate-500">Sporcu bulunamadı.</li>}
        </ul>
      )}

      {isStaff && <div className="card overflow-x-auto p-0">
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
                  <td>
                    <Link href={`/panel/uyeler/${m.id}`} className="flex items-center gap-3 font-medium text-brand-600">
                      <MemberAvatar member={m} size={36} branch={m.branch.name} />
                      {m.firstName} {m.lastName}
                    </Link>
                  </td>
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
      </div>}

      {/* Arama sonuçları önce; yeni üye ekleme listenin altında (Serkan 2026-12-10) */}
      {isStaff && <NewMemberForm isAdmin={user.role === "ADMIN"} branches={branches} groups={groups.map((g) => ({ id: g.id, name: g.name, branchId: g.branchId }))} />}
      {user.role === "ADMIN" && <Link href="/panel/uyeler/tc-yukle" className="btn-secondary inline-flex h-11 items-center">🪪 Sporcu TC&apos;lerini toplu yükle</Link>}

    </div>
  );
}
