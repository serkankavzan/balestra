"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { generateTempPassword, hashPassword, requireUser, STAFF_ROLES } from "@/lib/auth";
import { fromKurus, periodOf, planMonthlyDues, toKurus } from "@/lib/billing";
import { recordManualPayment } from "@/lib/payments/service";

const optionalDate = z
  .string()
  .optional()
  .transform((v) => (v ? new Date(`${v}T00:00:00Z`) : null));

const memberSchema = z.object({
  firstName: z.string().trim().min(1, "Ad gerekli"),
  lastName: z.string().trim().min(1, "Soyad gerekli"),
  birthDate: optionalDate,
  phone: z.string().trim().optional(),
  branchId: z.string().min(1, "Şube seçin"),
  groupId: z.string().optional(),
  startDate: z.string().min(1, "Başlangıç tarihi gerekli"),
});

export async function createMember(formData: FormData) {
  const user = await requireUser(STAFF_ROLES);
  const data = memberSchema.parse(Object.fromEntries(formData));
  const branch = await db.branch.findFirstOrThrow({ where: { id: data.branchId, clubId: user.clubId } });
  const member = await db.member.create({
    data: {
      clubId: user.clubId,
      branchId: branch.id,
      groupId: data.groupId || null,
      firstName: data.firstName.toLocaleUpperCase("tr-TR"),
      lastName: data.lastName.toLocaleUpperCase("tr-TR"),
      birthDate: data.birthDate,
      phone: data.phone || null,
      startDate: new Date(`${data.startDate}T00:00:00Z`),
    },
  });
  redirect(`/panel/uyeler/${member.id}`);
}

export async function setMemberStatus(memberId: string, status: "ACTIVE" | "PASSIVE") {
  const user = await requireUser(STAFF_ROLES);
  await db.member.updateMany({ where: { id: memberId, clubId: user.clubId }, data: { status } });
  revalidatePath(`/panel/uyeler/${memberId}`);
}

export type GuardianState = { error?: string; created?: { email: string; password: string }; linked?: string };

const guardianSchema = z.object({
  memberId: z.string().min(1),
  name: z.string().trim().min(2, "Veli adı gerekli"),
  email: z.string().trim().toLowerCase().email("Geçerli bir e-posta girin"),
  phone: z.string().trim().optional(),
  relation: z.string().trim().default("Veli"),
});

export async function addGuardian(_prev: GuardianState, formData: FormData): Promise<GuardianState> {
  const user = await requireUser(STAFF_ROLES);
  const parsed = guardianSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const d = parsed.data;
  const member = await db.member.findFirst({ where: { id: d.memberId, clubId: user.clubId } });
  if (!member) return { error: "Üye bulunamadı" };

  const existing = await db.user.findUnique({ where: { email: d.email } });
  if (existing && (existing.clubId !== user.clubId || existing.role !== "PARENT")) {
    return { error: "Bu e-posta başka bir hesapta kullanılıyor" };
  }
  let created: GuardianState["created"];
  let parentId = existing?.id;
  if (!parentId) {
    const password = generateTempPassword();
    const parent = await db.user.create({
      data: {
        clubId: user.clubId,
        email: d.email,
        name: d.name,
        phone: d.phone || null,
        role: "PARENT",
        passwordHash: await hashPassword(password),
      },
    });
    parentId = parent.id;
    created = { email: d.email, password };
  }
  await db.guardian.upsert({
    where: { userId_memberId: { userId: parentId, memberId: member.id } },
    create: { userId: parentId, memberId: member.id, relation: d.relation || "Veli" },
    update: { relation: d.relation || "Veli" },
  });
  revalidatePath(`/panel/uyeler/${member.id}`);
  return created ? { created } : { linked: d.email };
}

const invoiceSchema = z.object({
  memberId: z.string().min(1),
  type: z.string().trim().min(1),
  description: z.string().trim().optional(),
  amount: z.string().min(1),
  dueDate: z.string().min(1),
});

export async function createInvoice(formData: FormData) {
  const user = await requireUser(STAFF_ROLES);
  const d = invoiceSchema.parse(Object.fromEntries(formData));
  const member = await db.member.findFirstOrThrow({ where: { id: d.memberId, clubId: user.clubId } });
  await db.invoice.create({
    data: {
      clubId: user.clubId,
      memberId: member.id,
      type: d.type.toLocaleUpperCase("tr-TR"),
      description: d.description || null,
      amount: fromKurus(toKurus(d.amount)),
      dueDate: new Date(`${d.dueDate}T00:00:00Z`),
    },
  });
  revalidatePath(`/panel/uyeler/${member.id}`);
}

export async function markInvoicesPaid(formData: FormData) {
  const user = await requireUser(STAFF_ROLES);
  const ids = formData.getAll("invoiceId").map(String).filter(Boolean);
  const method = formData.get("method") === "TRANSFER" ? "TRANSFER" : "CASH";
  if (ids.length) await recordManualPayment({ clubId: user.clubId, invoiceIds: ids, method, recordedById: user.id });
  const back = String(formData.get("back") ?? "/panel/aidatlar");
  revalidatePath(back);
}

export async function cancelInvoice(invoiceId: string) {
  const user = await requireUser(STAFF_ROLES);
  const inv = await db.invoice.findFirstOrThrow({ where: { id: invoiceId, clubId: user.clubId } });
  await db.invoice.updateMany({ where: { id: inv.id, status: "OPEN" }, data: { status: "CANCELLED" } });
  revalidatePath(`/panel/uyeler/${inv.memberId}`);
  revalidatePath("/panel/aidatlar");
}

export type DuesState = { message?: string; error?: string };

export async function generateDues(_prev: DuesState, formData: FormData): Promise<DuesState> {
  const user = await requireUser(STAFF_ROLES);
  const period = String(formData.get("period") || periodOf(new Date()));
  if (!/^\d{4}-\d{2}$/.test(period)) return { error: "Dönem YYYY-AA biçiminde olmalı" };
  const members = await db.member.findMany({
    where: { clubId: user.clubId },
    include: { group: true },
  });
  const billed = await db.invoice.findMany({
    // Herhangi bir aidat/grup ücreti kaydı o dönem için varsa tekrar oluşturulmaz
    where: { clubId: user.clubId, period, status: { not: "CANCELLED" } },
    select: { memberId: true },
  });
  const plan = planMonthlyDues(
    members.map((m) => ({
      memberId: m.id,
      status: m.status,
      startDate: m.startDate,
      endDate: m.endDate,
      group: m.group ? { name: m.group.name, monthlyFee: m.group.monthlyFee } : null,
      monthlyFee: m.monthlyFee,
    })),
    period,
    new Set(billed.map((b) => b.memberId)),
  );
  const res = await db.invoice.createMany({
    data: plan.map((p) => ({
      clubId: user.clubId,
      memberId: p.memberId,
      type: "AİDAT",
      period: p.period,
      description: p.description,
      amount: p.amount,
      dueDate: p.dueDate,
    })),
    skipDuplicates: true,
  });
  revalidatePath("/panel/aidatlar");
  revalidatePath("/panel");
  return { message: `${period} dönemi için ${res.count} aidat oluşturuldu.` };
}

export type ResetState = { error?: string; password?: string; email?: string };

/** Veliye yeni geçici şifre verir; şifre yalnızca bir kez gösterilir. */
export async function resetParentPassword(_prev: ResetState, formData: FormData): Promise<ResetState> {
  const user = await requireUser(STAFF_ROLES);
  const parentId = String(formData.get("parentId") ?? "");
  const parent = await db.user.findFirst({ where: { id: parentId, clubId: user.clubId, role: "PARENT" } });
  if (!parent) return { error: "Veli bulunamadı" };
  const password = generateTempPassword();
  await db.$transaction([
    db.user.update({ where: { id: parent.id }, data: { passwordHash: await hashPassword(password) } }),
    db.session.deleteMany({ where: { userId: parent.id } }),
  ]);
  return { password, email: parent.email };
}

export async function setMemberFee(formData: FormData) {
  const user = await requireUser(STAFF_ROLES);
  const memberId = String(formData.get("memberId") ?? "");
  const raw = String(formData.get("monthlyFee") ?? "").trim();
  await db.member.updateMany({
    where: { id: memberId, clubId: user.clubId },
    data: { monthlyFee: raw ? fromKurus(toKurus(raw)) : null },
  });
  revalidatePath(`/panel/uyeler/${memberId}`);
}

const leftSchema = z.object({
  memberId: z.string().min(1),
  leftAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  leftNote: z.string().trim().max(500).optional(),
});

/**
 * Sporcu kulüpten ayrıldı: pasife alınır, ayrılış ayından sonraki açık borçları iptal edilir,
 * veli portalından çıkar. Başka aktif sporcusu olmayan velilerin oturumları kapatılır.
 */
export async function markMemberLeft(formData: FormData) {
  const user = await requireUser(STAFF_ROLES);
  const d = leftSchema.parse(Object.fromEntries(formData));
  const leftAt = new Date(`${d.leftAt}T00:00:00Z`);
  const monthEnd = new Date(Date.UTC(leftAt.getUTCFullYear(), leftAt.getUTCMonth() + 1, 0));

  const member = await db.member.findFirst({
    where: { id: d.memberId, clubId: user.clubId },
    include: { guardians: true },
  });
  if (!member) return;

  await db.$transaction([
    db.member.update({
      where: { id: member.id },
      data: { status: "PASSIVE", leftAt, endDate: leftAt, leftNote: d.leftNote || null },
    }),
    db.invoice.updateMany({
      where: { memberId: member.id, status: "OPEN", dueDate: { gt: monthEnd } },
      data: { status: "CANCELLED" },
    }),
  ]);

  for (const g of member.guardians) {
    const stillActive = await db.member.count({ where: { status: "ACTIVE", guardians: { some: { userId: g.userId } } } });
    if (stillActive === 0) await db.session.deleteMany({ where: { userId: g.userId } });
  }
  revalidatePath(`/panel/uyeler/${member.id}`);
  revalidatePath("/panel");
}

/** Yanlışlıkla "ayrıldı" işaretlendiyse geri alır (iptal edilen borçlar iptal kalır). */
export async function undoMemberLeft(memberId: string) {
  const user = await requireUser(STAFF_ROLES);
  await db.member.updateMany({
    where: { id: memberId, clubId: user.clubId },
    data: { status: "ACTIVE", leftAt: null, endDate: null, leftNote: null },
  });
  revalidatePath(`/panel/uyeler/${memberId}`);
  revalidatePath("/panel");
}
