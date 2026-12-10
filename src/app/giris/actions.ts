"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { createSession, destroySession, homeFor, verifyPassword, parentHasActiveChild, trainerBlocked } from "@/lib/auth";

const schema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

export type LoginState = { error?: string };

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "E-posta ve şifrenizi kontrol edin." };
  const user = await db.user.findUnique({ where: { email: parsed.data.email } });
  if (!user?.passwordHash || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
    return { error: "E-posta veya şifre hatalı." };
  }
  if (user.role === "PARENT" && !(await parentHasActiveChild(user.id))) {
    return { error: "Kulüpte aktif sporcu kaydınız bulunmuyor. Bilgi için kulüple iletişime geçin." };
  }
  if (user.role === "TRAINER" && (await trainerBlocked(user.id))) {
    return { error: "Antrenör hesabınız pasife alındı. Bilgi için kulüp yönetimiyle görüşün." };
  }
  await createSession(user.id);
  redirect(user.mustChangePassword ? "/sifre-belirle" : homeFor(user.role));
}

export async function logout() {
  await destroySession();
  redirect("/giris");
}
