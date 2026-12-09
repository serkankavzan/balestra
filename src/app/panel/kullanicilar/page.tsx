import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { removeStaff, setStaffRole } from "./actions";
import { AddStaffForm, ResetButton } from "./forms";

export const metadata: Metadata = { title: "Kullanıcılar" };

const ROLE: Record<string, [string, string]> = {
  ADMIN: ["Yönetici", "bg-violet-100 text-violet-800"],
  STAFF: ["Personel", "bg-sky-100 text-sky-800"],
  TRAINER: ["Antrenör", "bg-amber-100 text-amber-800"],
};

export default async function UsersPage() {
  const me = await requireUser(["ADMIN"]);
  const users = await db.user.findMany({
    where: { clubId: me.clubId, role: { in: ["ADMIN", "STAFF", "TRAINER"] }, passwordHash: { not: null } },
    include: { coach: { include: { branch: true } } },
    orderBy: [{ role: "asc" }, { name: "asc" }],
  });
  const parents = await db.user.count({ where: { clubId: me.clubId, role: "PARENT" } });
  const parentsActive = await db.user.count({ where: { clubId: me.clubId, role: "PARENT", passwordHash: { not: null }, mustChangePassword: false } });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Kullanıcılar</h1>
        <p className="text-slate-500">Panele girebilen kişiler. Geçici şifreyle açılan herkes ilk girişte kendi şifresini belirler, sonra e-postasını ve şifresini Hesabım&apos;dan değiştirebilir.</p>
      </div>

      <section className="card space-y-3">
        <h2 className="text-lg font-semibold">Yönetici Ekle</h2>
        <AddStaffForm />
      </section>

      <section className="card space-y-2">
        <h2 className="text-lg font-semibold">Panel kullanıcıları</h2>
        <ul className="divide-y divide-slate-100">
          {users.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-48 flex-1">
                <p className="font-semibold">{u.name} {u.id === me.id && <span className="text-sm font-normal text-slate-500">(siz)</span>}</p>
                <p className="text-sm text-slate-500">{u.email}{u.coach?.branch ? ` · ${u.coach.branch.name}` : ""}</p>
              </div>
              <span className={`rounded-full px-3 py-1 text-sm font-semibold ${ROLE[u.role][1]}`}>{ROLE[u.role][0]}</span>
              {u.mustChangePassword && <span className="rounded-full bg-amber-50 px-3 py-1 text-xs text-amber-800">ilk girişi bekliyor</span>}
              {u.id !== me.id && u.role !== "TRAINER" && (
                <>
                  <form action={setStaffRole.bind(null, u.id, u.role === "ADMIN" ? "STAFF" : "ADMIN")}>
                    <button className="rounded-lg bg-white px-3 py-2 text-sm font-semibold ring-1 ring-slate-300">{u.role === "ADMIN" ? "Personel yap" : "Yönetici yap"}</button>
                  </form>
                  <ResetButton userId={u.id} />
                  <form action={removeStaff.bind(null, u.id)}><button className="text-sm text-slate-500 underline hover:text-red-700">Girişi kapat</button></form>
                </>
              )}
              {u.role === "TRAINER" && u.coach && <Link href={`/panel/hocalar/${u.coach.id}`} className="text-sm font-medium text-brand-700">Hoca sayfası ›</Link>}
            </li>
          ))}
        </ul>
        <p className="pt-2 text-sm text-slate-500">Antrenör girişleri Hocalar sayfasından, veli girişleri sporcu sayfasından açılır. Veli hesabı: {parents}, şifresini belirleyip giren: {parentsActive}.</p>
      </section>
    </div>
  );
}
