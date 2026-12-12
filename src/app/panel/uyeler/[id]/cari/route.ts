import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { memberBalances } from "@/lib/balance";
import { toKurus } from "@/lib/billing";
import { buildXlsx, type Cell } from "@/lib/xlsx-simple";

const METHOD: Record<string, string> = { CASH: "Nakit", TRANSFER: "Havale/EFT", CARD: "Kart" };
const STATUS: Record<string, string> = { OPEN: "Açık", PAID: "Ödendi", CANCELLED: "İptal" };
const d = (x: Date | null | undefined) => (x ? new Date(x.getTime() + 3 * 3600_000).toISOString().slice(0, 10).split("-").reverse().join(".") : "");

/** Sporcunun cari hesap dökümü (Serkan 2026-12-12): borçlar, ödemeler, yürüyen bakiye; .xlsx */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "ADMIN" && user.role !== "STAFF")) return new NextResponse("Yetkisiz", { status: 403 });
  const { id } = await params;
  const m = await db.member.findFirst({ where: { id, clubId: user.clubId }, include: { branch: true, group: true } });
  if (!m) return new NextResponse("Bulunamadı", { status: 404 });

  const invoices = await db.invoice.findMany({ where: { memberId: m.id, status: { in: ["OPEN", "PAID"] } }, include: { payment: true } });
  const payments = await db.payment.findMany({ where: { memberId: m.id, status: "SUCCEEDED" }, include: { invoices: { include: { member: true } } } });

  type Row = { at: Date; date: string; kind: string; text: string; borc: number; alacak: number; extra: string };
  const rows: Row[] = [];
  for (const i of invoices) {
    rows.push({ at: i.createdAt, date: d(i.createdAt), kind: i.type, text: i.description ?? i.type, borc: toKurus(i.amount), alacak: 0,
      extra: `${STATUS[i.status]}${i.status === "OPEN" && toKurus(i.paidPart) > 0 ? " (kısmi)" : ""} · son gün ${d(i.dueDate)}${i.lucaNo ? ` · fatura ${i.lucaNo}` : ""}` });
    // Kartla ya da başka birinin tahsilatıyla kapanan borç
    if (i.status === "PAID" && i.payment && i.payment.memberId !== m.id) {
      rows.push({ at: i.paidAt ?? i.createdAt, date: d(i.paidAt), kind: "ÖDEME", text: `${i.description ?? i.type} ödendi`, borc: 0, alacak: toKurus(i.amount),
        extra: i.payment.method === "CARD" ? "Kartla ödeme" : "Başka sporcu adına girilen tahsilat" });
    }
  }
  for (const p of payments) {
    rows.push({ at: p.completedAt ?? p.createdAt, date: d(p.completedAt ?? p.createdAt), kind: "TAHSİLAT", text: `${METHOD[p.method] ?? p.method}${p.payerName ? ` · ${p.payerName}` : ""}`, borc: 0, alacak: toKurus(p.amount), extra: p.note ?? "" });
    for (const x of p.invoices.filter((x) => x.memberId !== m.id)) {
      rows.push({ at: p.completedAt ?? p.createdAt, date: d(p.completedAt ?? p.createdAt), kind: "KARDEŞ", text: `${x.member.firstName} ${x.member.lastName}: ${x.description ?? x.type}`, borc: toKurus(x.amount) - toKurus(x.paidPart), alacak: 0, extra: "Bu tahsilatla kapatılan kardeş borcu" });
    }
  }
  // Aynı gün: önce borç, sonra ödeme
  rows.sort((a, b) => Math.floor(a.at.getTime() / 60000) - Math.floor(b.at.getTime() / 60000) || (b.borc > 0 ? 1 : 0) - (a.borc > 0 ? 1 : 0) || a.at.getTime() - b.at.getTime());
  const sys = (await memberBalances(user.clubId, [m.id])).get(m.id)?.balance ?? 0;
  const calc = rows.reduce((t, r) => t + r.alacak - r.borc, 0);
  if (calc !== sys) rows.push({ at: new Date(), date: d(new Date()), kind: "DÜZELTME", text: "Kısmi / kardeş ödemesi farkı", borc: calc > sys ? calc - sys : 0, alacak: sys > calc ? sys - calc : 0, extra: "Sistem bakiyesiyle eşitleme" });

  const tl = (k: number) => k / 100;
  let run = 0;
  const sheet: Cell[][] = [
    [{ v: "Balestra Spor · Cari Hesap Dökümü", bold: true }],
    [{ v: "Sporcu", bold: true }, `${m.firstName} ${m.lastName}`],
    [{ v: "Şube / Grup", bold: true }, `${m.branch.name}${m.group ? ` · ${m.group.name}` : ""}`],
    [{ v: "Döküm tarihi", bold: true }, d(new Date())],
    [],
    ["Tarih", "Tür", "Açıklama", "Borç (TL)", "Alacak (TL)", "Bakiye (TL)", "Not"].map((v) => ({ v, bold: true })),
  ];
  let tb = 0, ta = 0;
  for (const r of rows) {
    run += r.alacak - r.borc; tb += r.borc; ta += r.alacak;
    sheet.push([r.date, r.kind, r.text, r.borc ? tl(r.borc) : null, r.alacak ? tl(r.alacak) : null, tl(run), r.extra]);
  }
  sheet.push([]);
  sheet.push([{ v: "TOPLAM", bold: true }, null, null, { v: tl(tb), bold: true, money: true }, { v: tl(ta), bold: true, money: true }, { v: tl(run), bold: true, money: true },
    { v: run < 0 ? "Borçlu" : run > 0 ? "Alacaklı" : "Bakiye sıfır", bold: true }]);
  const buf = await buildXlsx("Cari", sheet, [12, 12, 44, 14, 14, 14, 44], [3, 4, 5]);
  const name = `Cari_${m.firstName}_${m.lastName}_${d(new Date())}.xlsx`.replace(/\s+/g, "_");
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="cari.xlsx"; filename*=UTF-8''${encodeURIComponent(name)}`,
    },
  });
}
