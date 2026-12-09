"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { generateTempPassword, hashPassword, requireUser } from "@/lib/auth";

export type StaffState = { error?: string; email?: string; password?: string; name?: string };

const schema = z.object({
  name: z.string().trim().min(3, "Ad soyad yazın."),
  email: z.string().trim().toLowerCase().email("Geçerli bir e-posta yazın."),
  role: z.enum(["ADMIN", "STAFF"]),
});

/** Yönetici, başka birine yönetici (veya personel) girişi açar. Geçici şifre bir kez gösterilir. */
export async function addStaff(_prev: StaffState, formData: FormData): Promise<StaffState> {
  const me = await requireUser(["ADMIN"]);
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  if (await db.user.findUnique({ where: { email: d.email } })) return { error: "Bu e-posta başka bir hesapta kullanılıyor." };
  const password = generateTempPassword();
  await db.user.create({
    data: { clubId: me.clubId, email: d.email, name: d.name, role: d.role, passwordHash: await hashPassword(password), mustChangePassword: true },
  });
  revalidatePath("/panel/kullanicilar");
  return { email: d.email, password, name: d.name };
}

export async function resetStaffPassword(userId: string): Promise<StaffState> {
  const me = await requireUser(["ADMIN"]);
  const u = await db.user.findFirst({ where: { id: userId, clubId: me.clubId, role: { in: ["ADMIN", "STAFF", "TRAINER"] } } });
  if (!u) return { error: "Kullanıcı bulunamadı." };
  const password = generateTempPassword();
  await db.$transaction([
    db.user.update({ where: { id: u.id }, data: { passwordHash: await hashPassword(password), mustChangePassword: true } }),
    db.session.deleteMany({ where: { userId: u.id } }),
  ]);
  return { email: u.email, password, name: u.name };
}

export async function setStaffRole(userId: string, role: "ADMIN" | "STAFF") {
  const me = await requireUser(["ADMIN"]);
  if (userId === me.id) return;
  await db.user.updateMany({ where: { id: userId, clubId: me.clubId, role: { in: ["ADMIN", "STAFF"] } }, data: { role } });
  revalidatePath("/panel/kullanicilar");
}

/** Girişi kapatır. Kişi kendi hesabını kapatamaz. */
export async function removeStaff(userId: string) {
  const me = await requireUser(["ADMIN"]);
  if (userId === me.id) return;
  const u = await db.user.findFirst({ where: { id: userId, clubId: me.clubId, role: { in: ["ADMIN", "STAFF"] } } });
  if (!u) return;
  await db.session.deleteMany({ where: { userId: u.id } });
  try {
    await db.user.delete({ where: { id: u.id } });
  } catch {
    // Kayıtlarda adı geçiyorsa silinmez; girişi kapatılır
    await db.user.update({ where: { id: u.id }, data: { passwordHash: null, role: "STAFF", email: `kapali-${u.id}@balestra.invalid` } });
  }
  revalidatePath("/panel/kullanicilar");
}
