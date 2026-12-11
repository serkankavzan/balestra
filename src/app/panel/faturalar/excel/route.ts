import { NextResponse } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { buildEArsivExcel, kdvOf, PRODUCT_CODES, placeOf } from "@/lib/luca/earsiv";
import { buyerOf, viewWhere } from "@/lib/luca/invoices";

/**
 * Her satır için seçim: "x" = Excel'e (şimdi kes), "later" = sonra kesilecek, "skip" = kesilmeyecek, "wait" = bekliyor.
 * Durumlar kaydedilir; "x" seçilenler Luca e-Arşiv Excel'i olarak iner ve "aktarıldı" işaretlenir.
 */
type Inv = Awaited<ReturnType<typeof loadInvoices>>[number];
export const LUCA_MAX = 25;

const loadInvoices = (where: Prisma.InvoiceWhereInput) =>
  db.invoice.findMany({ where, include: { member: { include: { branch: true } } }, orderBy: [{ lucaNo: "asc" }, { createdAt: "asc" }] });

/** Borcun ayı: aidatta dönem (2026-12), diğerlerinde borcun yazıldığı ay → "Aralık 2026". */
function monthLabel(inv: { period: string | null; createdAt: Date }) {
  const ym = inv.period && /^\d{4}-\d{2}$/.test(inv.period) ? inv.period : new Date(inv.createdAt.getTime() + 3 * 3600_000).toISOString().slice(0, 7);
  const [y, m] = ym.split("-").map(Number);
  const name = new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString("tr-TR", { month: "long", timeZone: "UTC" });
  return `${name.charAt(0).toLocaleUpperCase("tr-TR")}${name.slice(1)} ${y}`;
}

/** Excel satırları: kalem adı ve not sadece ana başlık (AİDAT, ÖZEL DERS, KIYAFET, EKİPMAN, HARCIRAH). */
function toRows(list: Inv[], date: Date) {
  return list.map((inv) => {
    const prod = PRODUCT_CODES[inv.type] ?? { code: inv.type, name: inv.type };
    const b = buyerOf(inv);
    return {
      no: inv.lucaNo!, date, buyerName: b.name, buyerTckn: b.tckn, ...placeOf(inv.member.branch.name),
      productCode: prod.code, note: `${prod.name} ${monthLabel(inv)}`, amount: inv.amount.toString(), kdvRate: kdvOf(inv.type),
    };
  });
}

const xlsx = (buf: Buffer, name: string) =>
  new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}"`,
    },
  });

/** Daha önce aktarılmış bir partinin Excel'ini aynı numaralar ve aynı fatura tarihiyle yeniden üretir (?parti=<lucaExportedAt ISO>). */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return new NextResponse("Yetkisiz", { status: 403 });
  const parti = new URL(req.url).searchParams.get("parti") ?? "";
  const at = new Date(parti);
  if (Number.isNaN(at.getTime())) return new NextResponse("Parti bulunamadı", { status: 404 });
  const list = await loadInvoices({ clubId: user.clubId, lucaExportedAt: at, lucaNo: { not: null } });
  if (list.length === 0) return new NextResponse("Parti bulunamadı", { status: 404 });
  const day = new Date(at.getTime() + 3 * 3600_000).toISOString().slice(0, 10);
  return xlsx(await buildEArsivExcel(toRows(list, at)), `Balestra_eArsiv_${day}_${list.length}.xlsx`);
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return new NextResponse("Yetkisiz", { status: 403 });
  const f = await req.formData();
  const ym = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
  const back = `/panel/faturalar?g=kesilecek`;
  const choice = new Map<string, string>();
  for (const [k, v] of f.entries()) if (k.startsWith("s_")) choice.set(k.slice(2), String(v));
  const ids = [...choice.keys()];
  const own = await loadInvoices({ id: { in: ids }, clubId: user.clubId, status: { in: ["OPEN", "PAID"] }, lucaExportedAt: null });
  const byStatus = (c: string, st: string | null) => db.invoice.updateMany({ where: { id: { in: own.filter((i) => choice.get(i.id) === c).map((i) => i.id) } }, data: { lucaStatus: st } });
  await byStatus("later", "LATER");
  await byStatus("skip", "SKIP");
  await byStatus("wait", null);
  // Luca bir yüklemede yalnızca 25 fatura işledi (Serkan 2026-12-11: 101'lik dosyadan ilk 25'i kesildi),
  // bu yüzden her Excel en fazla 25 fatura; kalanlar Kesilecek'te bekler, tekrar basılınca sıradaki 25 iner.
  // Sayfa eski kalmış olabilir (başka sekmede Kesilmeyecek'e alınan kalem vb.): basıldığı an DB'de hâlâ Kesilecek olanlar alınır (Serkan 2026-12-11)
  const fresh = new Set((await db.invoice.findMany({ where: { id: { in: ids }, clubId: user.clubId, amount: { gt: 0 }, ...viewWhere("kesilecek") }, select: { id: true } })).map((i) => i.id));
  const list = own.filter((i) => choice.get(i.id) === "x" && fresh.has(i.id)).slice(0, LUCA_MAX);
  if (list.length === 0) return NextResponse.redirect(new URL(`${back}&kaydedildi=1`, req.url), 303);

  const year = String(new Date(Date.now() + 3 * 3600_000).getUTCFullYear());
  // Numara yalnızca Luca'ya gönderilmiş faturalardan devam eder; gönderilmemiş kalemin önceden ayrılmış numarası
  // (ör. listeden çıkarılınca) boşluk bırakmasın diye her dosyada sıra baştan verilir (Serkan 2026-12-11: 1607 atlandı).
  const last = await db.invoice.findFirst({ where: { clubId: user.clubId, lucaNo: { startsWith: `BLS${year}` }, lucaExportedAt: { not: null } }, orderBy: { lucaNo: "desc" }, select: { lucaNo: true } });
  // Luca'da elle kesilen son fatura numarası (Serkan 2026-12-10: son kesilen BLS2026000001544); numaralar bundan sonra devam eder.
  const SEQ_FLOOR: Record<string, number> = { "2026": 1618 }; // 1618 Luca'da başka yerden kesildi (Serkan 2026-12-11)
  let seq = Math.max(last?.lucaNo ? Number(last.lucaNo.slice(7)) : 0, SEQ_FLOOR[year] ?? 0);
  // Tekrar kesilenlerin eski numaraları da kullanılmış sayılır (aynı numara Luca'ya iki kez gitmesin).
  const prev = await db.invoice.findMany({ where: { clubId: user.clubId, lucaPrevNo: { contains: `BLS${year}` } }, select: { lucaPrevNo: true } });
  for (const p of prev) for (const no of (p.lucaPrevNo ?? "").split(/,\s*/)) if (no.startsWith(`BLS${year}`)) seq = Math.max(seq, Number(no.slice(7)));
  const now = new Date();
  // Gönderilmemiş kalemlerde ayrılmış ama sıranın ilerisinde kalan numaralar bırakılır (çakışma olmasın, sıra boşluksuz olsun)
  const reserved = await db.invoice.findMany({ where: { clubId: user.clubId, lucaExportedAt: null, lucaNo: { startsWith: `BLS${year}` } }, select: { id: true, lucaNo: true } });
  const release = reserved.filter((r) => Number(r.lucaNo!.slice(7)) > seq).map((r) => r.id);
  if (release.length) await db.invoice.updateMany({ where: { id: { in: release } }, data: { lucaNo: null } });
  // Sıranın gerisinde ayrılmış numara (ör. atlanan 1607) kalemde kalır ve o boşluğu doldurur
  for (const inv of list) inv.lucaNo = reserved.find((r) => r.id === inv.id && !release.includes(r.id))?.lucaNo ?? null;
  list.sort((a, b) => (a.lucaNo ? 0 : 1) - (b.lucaNo ? 0 : 1));
  for (const inv of list) {
    if (inv.lucaNo) continue;
    inv.lucaNo = `BLS${year}${String(++seq).padStart(9, "0")}`;
    await db.invoice.update({ where: { id: inv.id }, data: { lucaNo: inv.lucaNo } });
  }
  const buf = await buildEArsivExcel(toRows(list, now));
  await db.invoice.updateMany({ where: { id: { in: list.map((i) => i.id) } }, data: { lucaExportedAt: now, lucaStatus: null } });
  return xlsx(buf, `Balestra_eArsiv_${ym}_${list.length}.xlsx`);
}
