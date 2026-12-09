"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser, hashPassword, homeFor, requireUser, verifyPassword } from "@/lib/auth";

export type AccountState = { error?: string; ok?: string };

/** İlk girişte geçici şifre yerine kalıcı şifre belirleme. */
export async function setFirstPassword(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const user = await getCurrentUser();
  if (!user) redirect("/giris");
  const next = String(formData.get("next") ?? "");
  const again = String(formData.get("again") ?? "");
  if (next.length < 8) return { error: "Şifre en az 8 karakter olmalı." };
  if (next !== again) return { error: "Şifreler birbirini tutmuyor." };
  const row = await db.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
  if (row?.passwordHash && (await verifyPassword(next, row.passwordHash))) return { error: "Size verilen geçici şifreden farklı bir şifre seçin." };
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(next), mustChangePassword: false } });
  redirect(homeFor(user.role));
}

export async function changePassword(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const user = await requireUser();
  const current = String(formData.get("current") ?? "");
  const next = String(formData.get("next") ?? "");
  const again = String(formData.get("again") ?? "");
  const row = await db.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
  if (!row?.passwordHash || !(await verifyPassword(current, row.passwordHash))) return { error: "Mevcut şifre yanlış." };
  if (next.length < 8) return { error: "Yeni şifre en az 8 karakter olmalı." };
  if (next !== again) return { error: "Yeni şifreler birbirini tutmuyor." };
  if (next === current) return { error: "Yeni şifre eskisiyle aynı olamaz." };
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(next) } });
  return { ok: "Şifreniz değiştirildi." };
}

/** Kullanıcı giriş e-postasını kendisi değiştirir (şifresiyle onaylar). */
export async function changeEmail(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const user = await requireUser();
  const email = z.string().trim().toLowerCase().email().safeParse(formData.get("email"));
  if (!email.success) return { error: "Geçerli bir e-posta yazın." };
  const row = await db.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
  if (!row?.passwordHash || !(await verifyPassword(String(formData.get("current") ?? ""), row.passwordHash))) return { error: "Şifre yanlış." };
  if (email.data === user.email) return { error: "Bu zaten giriş e-postanız." };
  if (await db.user.findUnique({ where: { email: email.data } })) return { error: "Bu e-posta başka bir hesapta kullanılıyor." };
  await db.user.update({ where: { id: user.id }, data: { email: email.data } });
  revalidatePath("/", "layout");
  return { ok: `Giriş e-postanız ${email.data} oldu. Bundan sonra bu adresle girin.` };
}

export async function updateProfile(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const user = await requireUser();
  const name = String(formData.get("name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  if (name.length < 3) return { error: "Ad soyad yazın." };
  if (phone && !/^[+0-9 ()-]{10,20}$/.test(phone)) return { error: "Telefon numarası geçersiz." };
  await db.user.update({ where: { id: user.id }, data: { name, phone: phone || null } });
  revalidatePath("/", "layout");
  return { ok: "Bilgileriniz kaydedildi." };
}
