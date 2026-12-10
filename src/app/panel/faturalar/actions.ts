"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { LUCA_TYPES, lucaWhere, viewWhere, type LucaView } from "@/lib/luca/invoices";

const STATUS: Record<string, string | null> = { kesilecek: "CUT", bekleyen: "LATER", kesilmeyecek: "SKIP" };

/** Tek kalemi bölüme taşır. */
export async function markLuca(invoiceId: string, to: string) {
  const user = await requireUser(["ADMIN"]);
  if (!(to in STATUS)) return;
  await db.invoice.updateMany({ where: { id: invoiceId, clubId: user.clubId, lucaExportedAt: null }, data: { lucaStatus: STATUS[to] } });
  revalidatePath("/panel/faturalar");
}

/** Görünen (süzülmüş) listenin tamamını bölüme taşır. */
export async function markAllLuca(formData: FormData) {
  const user = await requireUser(["ADMIN"]);
  const to = String(formData.get("to") ?? "");
  const from = String(formData.get("from") ?? "") as LucaView;
  if (!(to in STATUS) || from === "aktarilan") return;
  const type = String(formData.get("tur") ?? "");
  const f = { type: (LUCA_TYPES as readonly string[]).includes(type) ? type : undefined, q: String(formData.get("q") ?? ""), ym: String(formData.get("ay") ?? "") || undefined };
  await db.invoice.updateMany({ where: { ...lucaWhere(user.clubId, f), ...viewWhere(from) }, data: { lucaStatus: STATUS[to] } });
  revalidatePath("/panel/faturalar");
}

/** Faturası kesilmiş kalemi, uyarı onaylandıktan sonra yeniden Kesilecek'e alır; eski numara saklanır. */
export async function reCutLuca(invoiceId: string) {
  const user = await requireUser(["ADMIN"]);
  const inv = await db.invoice.findFirst({ where: { id: invoiceId, clubId: user.clubId, lucaExportedAt: { not: null } } });
  if (!inv) return;
  const prev = [inv.lucaPrevNo, inv.lucaNo].filter(Boolean).join(", ");
  await db.invoice.update({ where: { id: inv.id }, data: { lucaPrevNo: prev || null, lucaNo: null, lucaExportedAt: null, lucaStatus: "CUT" } });
  revalidatePath("/panel/faturalar");
}

/** Yanlışlıkla "kesildi" sayılan kalemi Bekleyen'e geri alır (numarası tekrar kullanılmasın diye lucaPrevNo'da saklanır). */
export async function undoLuca(invoiceId: string) {
  const user = await requireUser(["ADMIN"]);
  const inv = await db.invoice.findFirst({ where: { id: invoiceId, clubId: user.clubId, lucaExportedAt: { not: null } } });
  if (!inv) return;
  const prev = [inv.lucaPrevNo, inv.lucaNo].filter(Boolean).join(", ");
  await db.invoice.update({ where: { id: inv.id }, data: { lucaPrevNo: prev || null, lucaNo: null, lucaExportedAt: null, lucaStatus: "LATER" } });
  revalidatePath("/panel/faturalar");
}
