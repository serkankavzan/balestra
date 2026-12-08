import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser, STAFF_ROLES } from "@/lib/auth";
import { categoryOf } from "@/lib/catalog";
import { money } from "@/components/format";
import { ItemImage } from "@/components/item-image";
import { removeItemImage } from "../../actions";
import { ImageUpload } from "./image-upload";

export const metadata: Metadata = { title: "Ürün görseli" };

export default async function ItemImagePage({ params }: PageProps<"/panel/fiyatlar/[id]">) {
  const user = await requireUser(STAFF_ROLES);
  const { id } = await params;
  const item = await db.chargeItem.findFirst({ where: { id, clubId: user.clubId } });
  if (!item) notFound();
  return (
    <div className="mx-auto max-w-lg space-y-5">
      <Link href="/panel/fiyatlar" className="text-sm text-brand-700">‹ Fiyat Listesi</Link>
      <div>
        <p className="text-xs uppercase text-slate-500">{categoryOf(item.category)?.label}</p>
        <h1 className="text-2xl font-bold">{item.name}</h1>
        <p className="text-slate-500">{item.price ? money(item.price) : "Fiyat girilmedi (Market'te görünmez)"}</p>
      </div>
      <div className="card space-y-4">
        {item.imageVersion ? (
          <ItemImage item={item} className="aspect-square w-full rounded-xl ring-1 ring-slate-100" />
        ) : (
          <div className="flex aspect-square w-full items-center justify-center rounded-xl bg-slate-100 text-slate-400">Görsel yok</div>
        )}
        <ImageUpload itemId={item.id} hasImage={!!item.imageVersion} />
        {item.imageVersion && (
          <form action={removeItemImage.bind(null, item.id)}>
            <button className="w-full text-sm text-slate-500 hover:text-accent-500">Görseli kaldır</button>
          </form>
        )}
      </div>
    </div>
  );
}
