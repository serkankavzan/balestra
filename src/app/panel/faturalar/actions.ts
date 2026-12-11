"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { lucaNextSeq } from "@/lib/luca/seq";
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
  await db.invoice.update({ where: { id: inv.id }, data: { lucaPrevNo: prev || null, lucaNo: null, lucaExportedAt: null, lucaConfirmedAt: null, lucaStatus: "CUT" } });
  revalidatePath("/panel/faturalar");
}

/** Yanlışlıkla "kesildi" sayılan kalemi Bekleyen'e geri alır (numarası tekrar kullanılmasın diye lucaPrevNo'da saklanır). */
export async function undoLuca(invoiceId: string) {
  const user = await requireUser(["ADMIN"]);
  const inv = await db.invoice.findFirst({ where: { id: invoiceId, clubId: user.clubId, lucaExportedAt: { not: null } } });
  if (!inv) return;
  const prev = [inv.lucaPrevNo, inv.lucaNo].filter(Boolean).join(", ");
  await db.invoice.update({ where: { id: inv.id }, data: { lucaPrevNo: prev || null, lucaNo: null, lucaExportedAt: null, lucaConfirmedAt: null, lucaStatus: "LATER" } });
  revalidatePath("/panel/faturalar");
}

/** En son gönderilen Excel partisi (yalnız o geri alınabilir; eskisi geri alınırsa numara sırası bozulur). */
async function latestBatch(clubId: string) {
  return (await db.invoice.findFirst({ where: { clubId, lucaExportedAt: { not: null } }, orderBy: { lucaExportedAt: "desc" }, select: { lucaExportedAt: true } }))?.lucaExportedAt ?? null;
}

/**
 * Luca dosyayı kabul etmediyse ya da bir kısmını kestiyse (Serkan 2026-12-11): son partide numarası `keepUpTo`'dan büyük olanlar
 * (keepUpTo boşsa hepsi) Kesilecek'e döner, numaraları boşa çıkar ve sıradaki dosya o numaradan devam eder.
 */
export async function undoLucaBatch(formData: FormData) {
  const user = await requireUser(["ADMIN"]);
  const at = String(formData.get("at") ?? "");
  const latest = await latestBatch(user.clubId);
  if (!latest || latest.toISOString() !== at) redirect("/panel/faturalar?g=aktarilan&hata=parti");
  const rows = await db.invoice.findMany({ where: { clubId: user.clubId, lucaExportedAt: latest }, select: { id: true, lucaNo: true, lucaConfirmedAt: true }, orderBy: { lucaNo: "asc" } });
  if (rows.some((r) => r.lucaConfirmedAt) && formData.get("mode") !== "kismi") redirect("/panel/faturalar?g=aktarilan&hata=onayli");
  const keepRaw = String(formData.get("keepUpTo") ?? "").replace(/\D/g, "");
  let back = rows;
  if (formData.get("mode") === "kismi") {
    if (!keepRaw) redirect("/panel/faturalar?g=aktarilan&hata=no");
    const keep = Number(keepRaw.slice(-9));
    if (!rows.some((r) => Number(r.lucaNo?.slice(7)) === keep)) redirect("/panel/faturalar?g=aktarilan&hata=no");
    back = rows.filter((r) => Number(r.lucaNo?.slice(7)) > keep);
    // Luca'nın kestiği ilk kısım onaylanmış sayılır
    await db.invoice.updateMany({ where: { id: { in: rows.filter((r) => !back.includes(r)).map((r) => r.id) } }, data: { lucaConfirmedAt: new Date() } });
  }
  await db.invoice.updateMany({ where: { id: { in: back.map((r) => r.id) } }, data: { lucaNo: null, lucaExportedAt: null, lucaConfirmedAt: null, lucaStatus: "CUT" } });
  // Elle girilmiş "devam numarası" bu partiden büyükse anlamını yitirir
  await db.club.update({ where: { id: user.clubId }, data: { lucaNextNo: null } });
  revalidatePath("/panel/faturalar");
  redirect(`/panel/faturalar?g=${back.length === rows.length ? "kesilecek" : "aktarilan"}&geri=${back.length}`);
}

/** Aksilik olursa (ör. numara Luca'da başka yerde kullanıldı) sıradaki fatura numarasını elle ayarlar; yalnız ileri alınabilir. */
export async function setLucaNextNo(formData: FormData) {
  const user = await requireUser(["ADMIN"]);
  const raw = String(formData.get("no") ?? "").replace(/\D/g, "");
  const back = String(formData.get("back") ?? "kesilecek");
  if (formData.get("mode") === "otomatik") {
    await db.club.update({ where: { id: user.clubId }, data: { lucaNextNo: null } });
    revalidatePath("/panel/faturalar");
    redirect(`/panel/faturalar?g=${back}`);
  }
  const n = Number(raw.slice(-9));
  const { lastNo } = await lucaNextSeq(user.clubId);
  if (!raw || !n || n <= lastNo) redirect(`/panel/faturalar?g=${back}&hata=numara`);
  await db.club.update({ where: { id: user.clubId }, data: { lucaNextNo: n } });
  revalidatePath("/panel/faturalar");
  redirect(`/panel/faturalar?g=${back}&numara=${n}`);
}

/** Serkan Luca'da faturaların kesildiğini gördüğünde partiyi "Luca onayladı" olarak işaretler (yeşil). */
export async function confirmLucaBatch(formData: FormData) {
  const user = await requireUser(["ADMIN"]);
  const at = new Date(String(formData.get("at") ?? ""));
  if (isNaN(at.getTime())) return;
  await db.invoice.updateMany({ where: { clubId: user.clubId, lucaExportedAt: at, lucaConfirmedAt: null }, data: { lucaConfirmedAt: new Date() } });
  revalidatePath("/panel/faturalar");
}
