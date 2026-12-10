import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import type { Role } from "@/generated/prisma/enums";

const COOKIE = "balestra_session";
const SESSION_DAYS = 30;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

/** Veliye ilk girişte verilecek, okunması kolay geçici şifre. */
export function generateTempPassword() {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  const bytes = randomBytes(10);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.session.create({ data: { id: hashToken(token), userId, expiresAt } });
  const store = await cookies();
  store.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { id: hashToken(token) } });
  store.delete(COOKIE);
}

export async function getCurrentUser() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { id: hashToken(token) },
    include: { user: { include: { club: true } } },
  });
  if (!session || session.expiresAt < new Date()) return null;
  // Pasife alınan hocanın antrenör hesabı hiçbir şekilde sisteme giremez (Serkan 2026-12-10).
  if (session.user.role === "TRAINER" && (await trainerBlocked(session.user.id))) return null;
  return session.user;
}

/** Antrenör hesabı pasif bir hocaya bağlıysa true. */
export async function trainerBlocked(userId: string) {
  const coach = await db.coach.findUnique({ where: { userId }, select: { active: true } });
  return !!coach && !coach.active;
}

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

export const STAFF_ROLES: Role[] = ["ADMIN", "STAFF"];
/** Panelde antrenörün de girebildiği sayfalar (yoklama, özel dersler). */
export const PANEL_ROLES: Role[] = ["ADMIN", "STAFF", "TRAINER"];

export async function requireUser(roles?: Role[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/giris");
  if (user.mustChangePassword) redirect("/sifre-belirle");
  if (roles && !roles.includes(user.role)) redirect(homeFor(user.role));
  return user;
}

/** Veli portalına yalnızca en az bir aktif sporcusu olan veliler girebilir. */
export async function parentHasActiveChild(userId: string): Promise<boolean> {
  const n = await db.member.count({ where: { status: "ACTIVE", guardians: { some: { userId } } } });
  return n > 0;
}

export function homeFor(role: Role) {
  if (role === "PARENT") return "/veli";
    return "/panel";
}

/**
 * Antrenör ise bağlı olduğu hoca kaydını ve şubesini döner; yönetici/personel için null (her şeyi görür).
 * Hesabı hocaya bağlı olmayan antrenör hiçbir şube göremez.
 */
export async function trainerScope(user: CurrentUser) {
  if (user.role !== "TRAINER") return null;
  const coach = await db.coach.findUnique({ where: { userId: user.id } });
  return { coachId: coach?.id ?? "__none__", branchId: coach ? coach.branchId : "__none__", coachName: coach?.name ?? user.name };
}
