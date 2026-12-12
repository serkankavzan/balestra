import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";

/** Market stok depoları (Serkan 2026-12-10). Depo ayrımını yalnız yönetici görür. */
export const WAREHOUSES = [
  { key: "IST", label: "Balestra İstanbul" },
  { key: "IZM", label: "Balestra İzmir" },
  { key: "ANK", label: "Balestra Ankara" },
  { key: "KLOTHO", label: "Klotho Depo" },
] as const;
export type WarehouseKey = (typeof WAREHOUSES)[number]["key"];

export function warehouseLabel(key: string) {
  return WAREHOUSES.find((w) => w.key === key)?.label ?? key;
}

/** Sporcunun şubesine göre önce düşülecek depo. */
function homeWarehouse(branchName: string | null | undefined): WarehouseKey | null {
  const n = (branchName ?? "").toLocaleLowerCase("tr");
  if (n.includes("istanbul") || n.includes("i̇stanbul")) return "IST";
  if (n.includes("izmir") || n.includes("i̇zmir")) return "IZM";
  if (n.includes("ankara")) return "ANK";
  return null;
}

type Tx = Prisma.TransactionClient;

/** stockNote biçimi: "IST:1,KLOTHO:2" */
function parseNote(note: string | null) {
  return (note ?? "")
    .split(",")
    .map((p) => p.split(":"))
    .filter(([k, v]) => k && Number(v) > 0)
    .map(([k, v]) => ({ warehouse: k, qty: Number(v) }));
}

export function stockNoteText(note: string | null) {
  return parseNote(note)
    .map((p) => `${warehouseLabel(p.warehouse)}: ${p.qty}`)
    .join(", ");
}

/**
 * Ödenmiş (PAID) ve henüz stoktan düşülmemiş market siparişlerini stoktan düşer.
 * Önce sporcunun şubesinin deposundan, yetmezse diğer Balestra depolarından, en son Klotho'dan.
 * Stokta yoksa (eksiye düşmesin diye) yalnız var olan kadar düşer.
 */
export async function applyStock(tx: Tx, where: Prisma.InvoiceWhereInput) {
  const invoices = await tx.invoice.findMany({
    where: { AND: [where, { status: "PAID", stockApplied: false, itemId: { not: null } }] },
    include: { member: { select: { branch: { select: { name: true } } } } },
  });
  for (const inv of invoices) {
    const rows = await tx.itemStock.findMany({ where: { itemId: inv.itemId! } });
    let left = inv.quantity ?? 1;
    const used: string[] = [];
    if (rows.length) {
      const home = homeWarehouse(inv.member.branch?.name);
      const order = [...rows].sort((a, b) => rank(a.warehouse) - rank(b.warehouse));
      function rank(w: string) {
        if (w === home) return 0;
        if (w === "KLOTHO") return 9;
        return 1 + WAREHOUSES.findIndex((x) => x.key === w);
      }
      for (const r of order) {
        if (left <= 0) break;
        const take = Math.min(left, r.quantity);
        if (take <= 0) continue;
        await tx.itemStock.update({
          where: { itemId_warehouse: { itemId: r.itemId, warehouse: r.warehouse } },
          data: { quantity: { decrement: take } },
        });
        used.push(`${r.warehouse}:${take}`);
        left -= take;
      }
    }
    await tx.invoice.update({ where: { id: inv.id }, data: { stockApplied: true, stockNote: used.join(",") || null } });
  }
}

/** Ödemesi geri alınan siparişin ürünlerini düşüldüğü depolara geri koyar. */
export async function restoreStock(tx: Tx, where: Prisma.InvoiceWhereInput) {
  const invoices = await tx.invoice.findMany({ where: { AND: [where, { stockApplied: true }] } });
  for (const inv of invoices) {
    for (const p of parseNote(inv.stockNote)) {
      await tx.itemStock.upsert({
        where: { itemId_warehouse: { itemId: inv.itemId!, warehouse: p.warehouse } },
        update: { quantity: { increment: p.qty } },
        create: { itemId: inv.itemId!, warehouse: p.warehouse, quantity: p.qty },
      });
    }
    await tx.invoice.update({ where: { id: inv.id }, data: { stockApplied: false, stockNote: null } });
  }
}

export type StockInfo = {
  /** Depolardaki toplam adet */
  total: number;
  /** Ödeme bekleyen siparişlerde ayrılmış adet */
  reserved: number;
  /** Veli/antrenörün gördüğü: toplam − ayrılmış */
  available: number;
  byWarehouse: Record<string, number>;
};

/** Stok takibi yapılan ürünler (en az bir depo satırı olan). Takipsiz ürün haritada yoktur. */
export async function getStock(itemIds?: string[]): Promise<Map<string, StockInfo>> {
  const filter = itemIds ? { itemId: { in: itemIds } } : {};
  const [rows, open] = await Promise.all([
    db.itemStock.findMany({ where: filter }),
    db.invoice.groupBy({
      by: ["itemId"],
      where: { itemId: itemIds ? { in: itemIds } : { not: null }, status: { in: ["OPEN", "PENDING"] } },
      _sum: { quantity: true },
    }),
  ]);
  const map = new Map<string, StockInfo>();
  for (const r of rows) {
    const s = map.get(r.itemId) ?? { total: 0, reserved: 0, available: 0, byWarehouse: {} };
    s.total += r.quantity;
    s.byWarehouse[r.warehouse] = r.quantity;
    map.set(r.itemId, s);
  }
  for (const o of open) {
    const s = o.itemId ? map.get(o.itemId) : undefined;
    if (s) s.reserved = o._sum.quantity ?? 0;
  }
  for (const s of map.values()) s.available = Math.max(0, s.total - s.reserved);
  return map;
}
