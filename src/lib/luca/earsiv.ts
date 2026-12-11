import { readFile } from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";
import { toKurus } from "@/lib/billing";

/** Luca e-Arşiv toplu yükleme (Yükleme Araçları → e-Arşiv Fatura) şablonunu doldurur. */
export type EArsivRow = {
  no: string;
  date: Date;
  buyerName: string;
  buyerTckn: string;
  city: string;
  district: string;
  productCode: string;
  note: string;
  /** KDV dahil tutar (TL, "4500.00") */
  amount: string;
  kdvRate: number;
};

/** Ürün kodları: Luca → Araçlar → Ürün Bilgileri'nde aynı kodla tanımlı olmalı. */
/** KDV (Serkan 2026-12-10): aidat %20, özel ders %20, kıyafet %10, ekipman %10, harcırah %20. Fatura kalem adı/notu sadece ana başlık (AİDAT, ÖZEL DERS, KIYAFET, EKİPMAN, HARCIRAH). */
export const PRODUCT_CODES: Record<string, { code: string; name: string; kdv: number }> = {
  "AİDAT": { code: "AIDAT", name: "AİDAT", kdv: 20 },
  "ÖZEL DERS": { code: "OZELDERS", name: "ÖZEL DERS", kdv: 20 },
  "KIYAFET": { code: "KIYAFET", name: "KIYAFET", kdv: 10 },
  "EKİPMAN": { code: "EKIPMAN", name: "EKİPMAN", kdv: 10 },
  "HARCIRAH": { code: "HARCIRAH", name: "HARCIRAH", kdv: 20 },
  // Geçmişe ait borç = eski aidat borcu; Luca'da ayrı ürün yok, AİDAT ürünüyle kesilir (Claude'un varsayımı, Serkan'a söylendi)
  "GEÇMİŞ BORÇ": { code: "AIDAT", name: "AİDAT", kdv: 20 },
};
export const kdvOf = (type: string) => PRODUCT_CODES[type]?.kdv ?? 20;

/** Şube adından il / ilçe. */
export function placeOf(branchName: string): { city: string; district: string } {
  const n = branchName.toLocaleUpperCase("tr-TR");
  if (n.includes("ANKARA")) return { city: "ANKARA", district: "ÇANKAYA" };
  if (n.includes("İZMİR") || n.includes("IZMIR")) return { city: "İZMİR", district: "BAYRAKLI" };
  if (n.includes("İSTANBUL") || n.includes("ISTANBUL")) return { city: "İSTANBUL", district: "BEYLİKDÜZÜ" };
  return { city: "İSTANBUL", district: "BEYLİKDÜZÜ" };
}

/** KDV dahil tutardan matrah ve KDV (kuruş). */
export function splitVat(amount: string, rate: number) {
  const total = toKurus(amount);
  const base = Math.round(total / (1 + rate / 100));
  return { total, base, vat: total - base };
}

const tl = (k: number) => (Math.round(k) / 100).toFixed(2);

const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
type Cell = { col: string; v: string | number | null; s?: number; date?: boolean };
function cellXml(r: number, c: Cell) {
  const ref = `${c.col}${r}`;
  const st = c.s != null ? ` s="${c.s}"` : "";
  if (c.v == null) return `<c r="${ref}"${st}/>`;
  if (typeof c.v === "number") return `<c r="${ref}"${st}><v>${c.v}</v></c>`;
  return `<c r="${ref}"${st} t="inlineStr"><is><t>${esc(c.v)}</t></is></c>`;
}
const COLS = (n: number) => Array.from({ length: n }, (_, i) => (i < 26 ? String.fromCharCode(65 + i) : "A" + String.fromCharCode(65 + i - 26)));
/**
 * Sayfadaki 2. satırdan itibaren tüm satırları verilenlerle değiştirir. Luca her satırda şablondaki
 * bütün sütunların (boş da olsa) bulunmasını bekliyor ("Cannot find column 25" hatası), bu yüzden eksik sütunlar boş hücreyle doldurulur.
 */
function fillSheet(xml: string, rows: Cell[][], width: number) {
  const cols = COLS(width);
  const last = cols[width - 1];
  let out = xml.replace(/<row r="(\d+)"[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g, (whole, n) => {
    const r = Number(n);
    if (r < 2) return whole;
    if (r > 2) return "";
    return rows.map((data, i) => {
      const rr = i + 2;
      const by = new Map(data.map((c) => [c.col, c]));
      return `<row r="${rr}" spans="1:${width}">${cols.map((col) => cellXml(rr, by.get(col) ?? { col, v: null, s: 11 })).join("")}</row>`;
    }).join("");
  });
  out = out.replace(/<dimension ref="[^"]*"\/>/, `<dimension ref="A1:${last}${Math.max(1, rows.length + 1)}"/>`);
  return out;
}
/** Excel tarih seri numarası */
const serial = (d: Date) => Math.round(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / 86_400_000) + 25569;

export async function buildEArsivExcel(rows: EArsivRow[]): Promise<Buffer> {
  const zip = await JSZip.loadAsync(await readFile(path.join(process.cwd(), "src/lib/luca/earsiv-sablon.xlsx")));
  const head: Cell[][] = [];
  const items: Cell[][] = [];
  for (const r of rows) {
    const { total, base, vat } = splitVat(r.amount, r.kdvRate);
    const trDay = new Date(r.date.getTime() + 3 * 3600_000);
    head.push([
      { col: "A", v: r.no, s: 8 },
      { col: "B", v: serial(trDay), s: 19 },
      { col: "D", v: "SATIS", s: 11 },
      { col: "I", v: Number(r.buyerTckn), s: 34 },
      { col: "J", v: r.buyerName, s: 26 },
      { col: "K", v: r.city, s: 26 },
      { col: "L", v: r.district, s: 11 },
      { col: "N", v: Number(tl(base)), s: 11 },
      { col: "O", v: Number(tl(total)), s: 11 },
      { col: "P", v: 0, s: 11 },
      { col: "Q", v: Number(tl(vat)), s: 11 },
      { col: "R", v: Number(tl(total)), s: 11 },
      { col: "S", v: "Türk Lirası", s: 11 },
      { col: "T", v: "TRY", s: 11 },
      { col: "U", v: 1, s: 11 },
      { col: "V", v: r.note, s: 11 },
      { col: "W", v: "ELEKTRONIK", s: 11 },
    ]);
    items.push([
      { col: "A", v: r.no, s: 8 },
      { col: "B", v: `${r.no}-D1`, s: 8 },
      { col: "C", v: r.productCode, s: 28 },
      { col: "D", v: 1, s: 8 },
      { col: "E", v: "Adet(UNIT)", s: 13 },
      { col: "F", v: "C62", s: 16 },
      { col: "G", v: Number(tl(base)), s: 15 },
      { col: "H", v: 0, s: 8 },
      { col: "I", v: 0, s: 8 },
      { col: "J", v: r.kdvRate, s: 8 },
      { col: "K", v: Number(tl(vat)), s: 8 },
      { col: "L", v: Number(tl(base)), s: 8 },
      { col: "N", v: r.note, s: 11 },
    ]);
  }
  const sheets: [string, Cell[][], number][] = [["xl/worksheets/sheet1.xml", head, 25], ["xl/worksheets/sheet2.xml", items, 17], ["xl/worksheets/sheet3.xml", [], 5]];
  for (const [name, data, width] of sheets) {
    const xml = await zip.file(name)!.async("string");
    zip.file(name, fillSheet(xml, data, width));
  }
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
