import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { hasKvkk } from "@/lib/kvkk";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ChildInfoForm } from "./child-form";

export const metadata: Metadata = { title: "Sporcu Bilgileri" };

export default async function EditChild({ params }: PageProps<"/veli/profil/sporcu/[memberId]">) {
  const user = await requireUser(["PARENT"]);
  const { memberId } = await params;
  const c = await db.member.findFirst({ where: { id: memberId, status: "ACTIVE", guardians: { some: { userId: user.id } } } });
  if (!c) notFound();
  if (!(await hasKvkk(user.id, c.id))) redirect("/veli/profil"); // KVKK onayı olmadan bilgi girilmez
  const values = {
    school: c.school, phone: c.phone, email: c.email, address: c.address, workAddress: c.workAddress,
    motherName: c.motherName, motherPhone: c.motherPhone, fatherName: c.fatherName, fatherPhone: c.fatherPhone,
    emergencyName: c.emergencyName, emergencyRelation: c.emergencyRelation, emergencyPhone: c.emergencyPhone,
  };
  return (
    <div className="space-y-4">
      <Link href="/veli/profil" className="text-sm text-brand-600">← Profil</Link>
      <h1 className="text-xl font-bold">✏️ {c.firstName} {c.lastName}</h1>
      <p className="text-sm text-slate-500">İletişim ve kişisel bilgileri güncelleyebilirsiniz. Doğum tarihi, grup ve lisans bilgisini kulüp düzenler.</p>
      <div className="card"><ChildInfoForm memberId={c.id} values={Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v ?? ""]))} /></div>
    </div>
  );
}
