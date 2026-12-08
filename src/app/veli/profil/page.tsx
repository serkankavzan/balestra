import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { LogoutButton } from "@/components/logout-button";
import { PasswordForm, PhoneForm } from "./forms";

export const metadata: Metadata = { title: "Profil" };

export default async function ParentProfile() {
  const user = await requireUser(["PARENT"]);
  const children = await db.member.findMany({
    where: { status: "ACTIVE", guardians: { some: { userId: user.id } } },
    include: { branch: true, group: true },
    orderBy: { firstName: "asc" },
  });
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Profil</h1>
      <div className="card space-y-1">
        <p className="text-lg font-semibold">{user.name}</p>
        <p className="text-sm text-slate-600">{user.email}</p>
      </div>
      <div className="card space-y-2">
        <h2 className="font-semibold">Sporcularım</h2>
        {children.map((c) => (
          <div key={c.id} className="flex items-center justify-between rounded-xl bg-slate-50 p-3">
            <span className="font-medium">{c.firstName} {c.lastName}</span>
            <span className="text-sm text-slate-500">{c.group?.name ?? c.branch.name}</span>
          </div>
        ))}
      </div>
      <PhoneForm phone={user.phone ?? ""} />
      <PasswordForm />
      <div className="text-center"><LogoutButton /></div>
    </div>
  );
}
