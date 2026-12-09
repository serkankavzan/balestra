import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { removeStaff } from "./actions";
import { AccountForm, ResetButton } from "./forms";

export const metadata: Metadata = { title: "Kullanıcılar" };

/** Sözleşme aidatı varsayılanı (Serkan): İzmir 11.500, İstanbul ve Ankara 13.500 TL. Formda değiştirilebilir. */
const defaultFee = (branch: string) => (branch.toLocaleLowerCase("tr").includes("izmir") ? "11.500" : "13.500");

export default async function UsersPage({ searchParams }: PageProps<"/panel/kullanicilar">) {
  const me = await requireUser(["ADMIN"]);
  const sp = await searchParams;
  const tab = sp.liste === "antrenor" ? "TRAINER" : sp.liste === "veli" ? "PARENT" : "ADMIN";
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const [branches, members, users, counts] = await Promise.all([
    db.branch.findMany({ where: { clubId: me.clubId }, include: { groups: { orderBy: { name: "asc" } } }, orderBy: { name: "asc" } }),
    db.member.findMany({ where: { clubId: me.clubId, status: "ACTIVE" }, include: { group: true, branch: true }, orderBy: [{ firstName: "asc" }, { lastName: "asc" }] }),
    db.user.findMany({
      where: {
        clubId: me.clubId,
        role: tab === "ADMIN" ? { in: ["ADMIN", "STAFF"] } : tab,
        ...(tab === "PARENT" ? { guardianOf: { some: { member: { status: "ACTIVE" } } } } : { passwordHash: { not: null } }),
        ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }, { guardianOf: { some: { member: { firstName: { contains: q, mode: "insensitive" } } } } }] } : {}),
      },
      include: { coach: { include: { branch: true } }, guardianOf: { include: { member: true } } },
      orderBy: { name: "asc" },
      take: 200,
    }),
    Promise.all([
      db.user.count({ where: { clubId: me.clubId, role: { in: ["ADMIN", "STAFF"] }, passwordHash: { not: null } } }),
      db.user.count({ where: { clubId: me.clubId, role: "TRAINER", passwordHash: { not: null } } }),
      db.user.count({ where: { clubId: me.clubId, role: "PARENT", guardianOf: { some: { member: { status: "ACTIVE" } } } } }),
    ]),
  ]);
  const tabs = [
    { key: "ADMIN", q: "", label: "Yöneticiler", n: counts[0] },
    { key: "TRAINER", q: "antrenor", label: "Antrenörler", n: counts[1] },
    { key: "PARENT", q: "veli", label: "Veliler", n: counts[2] },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Kullanıcılar</h1>
        <p className="text-slate-500">Yönetici, antrenör ve veli hesaplarını buradan açın. Geçici şifreyle giren herkes ilk girişte kendi şifresini belirler; e-postasını ve şifresini sonra kendisi değiştirebilir.</p>
      </div>

      <section className="card space-y-3">
        <h2 className="text-lg font-semibold">Yeni Hesap Aç</h2>
        <AccountForm
          branches={branches.map((b) => ({ id: b.id, name: b.name, fee: defaultFee(b.name) }))}
          groups={branches.flatMap((b) => b.groups.map((g) => ({ id: g.id, name: g.name, branchId: b.id })))}
          members={members.map((m) => ({ id: m.id, name: `${m.firstName} ${m.lastName}`, group: m.group?.name ?? m.branch.name }))} />
      </section>

      <section className="card space-y-3">
        <div className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <Link key={t.key} href={`/panel/kullanicilar${t.q ? `?liste=${t.q}` : ""}`}
              className={`rounded-full px-4 py-2 text-sm font-semibold ${tab === t.key ? "bg-violet-600 text-white" : "bg-white ring-1 ring-slate-200"}`}>{t.label} ({t.n})</Link>
          ))}
        </div>
        {tab === "PARENT" && (
          <form className="flex gap-2">
            <input type="hidden" name="liste" value="veli" />
            <input name="q" defaultValue={q} placeholder="Veli, e-posta veya sporcu adı" className="input h-11 flex-1" />
            <button className="btn-secondary h-11">Ara</button>
          </form>
        )}
        <ul className="divide-y divide-slate-100">
          {users.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-48 flex-1">
                <p className="font-semibold">{u.name} {u.id === me.id && <span className="text-sm font-normal text-slate-500">(siz)</span>}</p>
                <p className="text-sm text-slate-500">
                  {u.email}
                  {u.coach?.branch ? ` · ${u.coach.branch.name}` : ""}
                  {u.guardianOf.length > 0 && ` · ${u.guardianOf.filter((g) => g.member.status === "ACTIVE").map((g) => `${g.member.firstName} ${g.member.lastName}`).join(", ")}`}
                </p>
              </div>
              {u.mustChangePassword && <span className="rounded-full bg-amber-50 px-3 py-1 text-xs text-amber-800">ilk girişi bekliyor</span>}
              {u.role === "PARENT" && !u.passwordHash && <span className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">henüz şifre verilmedi</span>}
              {u.id !== me.id && (
                <>
                  <ResetButton userId={u.id} />
                  {u.role === "TRAINER" && u.coach && <Link href={`/panel/hocalar/${u.coach.id}`} className="text-sm font-medium text-brand-700">Hoca sayfası ›</Link>}
                  {u.passwordHash && <form action={removeStaff.bind(null, u.id)}><button className="text-sm text-slate-500 underline hover:text-red-700">Girişi kapat</button></form>}
                </>
              )}
            </li>
          ))}
          {users.length === 0 && <li className="py-4 text-sm text-slate-500">Kayıt yok.</li>}
        </ul>
      </section>
    </div>
  );
}
