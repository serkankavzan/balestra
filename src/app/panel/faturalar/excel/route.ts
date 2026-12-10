import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { buildEArsivExcel, kdvOf, PRODUCT_CODES, placeOf } from "@/lib/luca/earsiv";
import { buyerOf, LUCA_TYPES, paidForMonth } from "@/lib/luca/invoices";

/** Ayın ödenmiş borçlarını Luca e-Arşiv Excel'i olarak indirir ve "aktarıldı" işaretler. */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return new NextResponse("Yetkisiz", { status: 403 });
  const f = await req.formData();
  const ym = String(f.get("ay") ?? "");
  if (!/^\d{4}-\d{2}$/.test(ym)) return new NextResponse("Ay seçin", { status: 400 });
  const types = f.getAll("tip").map(String).filter((t) => (LUCA_TYPES as readonly string[]).includes(t));
  const onlyNew = f.get("yeni") === "1";
  const list = await paidForMonth(user.clubId, ym, types, onlyNew);
  if (list.length === 0) return NextResponse.redirect(new URL(`/panel/faturalar?ay=${ym}&bos=1`, req.url), 303);

  // Numara: BAL + yıl + 9 hane, yıl içinde sıralı (yalnız Excel'deki iki sayfayı birbirine bağlar)
  const year = ym.slice(0, 4);
  const last = await db.invoice.findFirst({ where: { clubId: user.clubId, lucaNo: { startsWith: `BAL${year}` } }, orderBy: { lucaNo: "desc" }, select: { lucaNo: true } });
  let seq = last?.lucaNo ? Number(last.lucaNo.slice(7)) : 0;
  const now = new Date();
  const rows = [];
  for (const inv of list) {
    const no = inv.lucaNo ?? `BAL${year}${String(++seq).padStart(9, "0")}`;
    if (!inv.lucaNo) await db.invoice.update({ where: { id: inv.id }, data: { lucaNo: no } });
    const p = placeOf(inv.member.branch.name);
    const prod = PRODUCT_CODES[inv.type] ?? { code: inv.type, name: inv.type };
    const b = buyerOf(inv);
    rows.push({
      no, date: inv.paidAt ?? now, buyerName: b.name, buyerTckn: b.tckn, ...p,
      productCode: prod.code, note: inv.description ?? prod.name,
      amount: inv.amount.toString(), kdvRate: kdvOf(inv.type),
    });
  }
  const buf = await buildEArsivExcel(rows);
  await db.invoice.updateMany({ where: { id: { in: list.map((i) => i.id) } }, data: { lucaExportedAt: now } });
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="Balestra_eArsiv_${ym}.xlsx"`,
    },
  });
}
