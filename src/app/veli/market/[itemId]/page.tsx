import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { categoryOf, CATEGORY_ICON, MARKET_CATEGORIES, type CategoryKey } from "@/lib/catalog";
import { Icons } from "@/components/action-tile";
import { BuyForm } from "./buy-form";
import { ItemImage } from "@/components/item-image";
import { StockBadge } from "@/components/stock-badge";
import { getStock } from "@/lib/stock";

export const metadata: Metadata = { title: "Market" };

export default async function ItemPage({ params }: PageProps<"/veli/market/[itemId]">) {
  const user = await requireUser(["PARENT"]);
  const { itemId } = await params;
  const item = await db.chargeItem.findFirst({ where: { id: itemId, clubId: user.clubId, active: true } });
  if (!item || !item.price || !MARKET_CATEGORIES.includes(item.category as CategoryKey)) notFound();
  const children = await db.member.findMany({
    where: { status: "ACTIVE", guardians: { some: { userId: user.id } } },
    select: { id: true, firstName: true, lastName: true },
    orderBy: { firstName: "asc" },
  });
  const cat = categoryOf(item.category)!;
  const available = (await getStock([item.id])).get(item.id)?.available;

  return (
    <div className="space-y-4">
      <Link href={`/veli/market?kategori=${cat.key}`} className="text-sm text-brand-600">← Market</Link>
      {item.imageVersion && <ItemImage item={item} className="aspect-square w-full rounded-2xl bg-white shadow-sm" />}
      <div className="card flex items-center gap-4">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">{Icons[CATEGORY_ICON[cat.key]]}</span>
        <div>
          <p className="text-xs uppercase text-slate-500">{cat.label}</p>
          <h1 className="text-lg font-bold">{item.name}</h1>
          <StockBadge available={available} />
        </div>
      </div>
      <BuyForm
        itemId={item.id}
        name={item.name}
        category={cat.label}
        unitKurus={Math.round(Number(item.price) * 100)}
        athletes={children.map((c) => ({ id: c.id, name: `${c.firstName} ${c.lastName}` }))}
        withQuantity={cat.key !== "OZEL_DERS"}
        maxQty={available ?? null}
        notePlaceholder={cat.key === "OZEL_DERS" ? "Tercih ettiğiniz gün/saat (isteğe bağlı)" : "Beden (örn. 12 yaş, S, M)"}
      />
    </div>
  );
}
