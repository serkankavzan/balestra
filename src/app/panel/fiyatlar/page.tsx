import type { Metadata } from "next";
import { PANEL_ROLES, requireUser } from "@/lib/auth";
import { money } from "@/components/format";
import { getCatalog } from "@/lib/catalog-server";
import { CATEGORIES, CATEGORY_ICON, OTHER_ITEM } from "@/lib/catalog";
import { Icons } from "@/components/action-tile";
import Link from "next/link";
import { ItemImage } from "@/components/item-image";
import { StockBadge } from "@/components/stock-badge";
import { getStock } from "@/lib/stock";
import { addCatalogItem, removeCatalogItem, saveCatalogPrices } from "../actions";

export const metadata: Metadata = { title: "Fiyat Listesi" };

export default async function PricesPage({ searchParams }: PageProps<"/panel/fiyatlar">) {
  const user = await requireUser(PANEL_ROLES);
  const saved = (await searchParams).kaydedildi === "1";
  const items = await getCatalog(user.clubId);
  const stock = await getStock(items.map((i) => i.id));

  if (user.role === "TRAINER") {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Fiyat Listesi</h1>
        {CATEGORIES.filter((c) => c.key === "KIYAFET" || c.key === "EKIPMAN" || c.key === "OZEL_DERS").map((c) => (
          <section key={c.key} className="card">
            <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold"><span className="text-brand-600">{Icons[CATEGORY_ICON[c.key]]}</span>{c.label}</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {items.filter((i) => i.category === c.key && i.name !== OTHER_ITEM && i.price).map((i) => (
                <div key={i.id} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3">
                  {i.imageVersion ? <ItemImage item={i} className="h-12 w-12 !p-0.5" /> : null}
                  <span className="flex-1 font-medium">{i.name}<StockBadge available={stock.get(i.id)?.available} className="ml-2 align-middle" /></span>
                  <b>{money(i.price!)}</b>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Fiyat Listesi</h1>
        <p className="text-sm text-slate-500">
          Velilerden alınabilecek kalemler. Fiyatı girilen Kıyafet, Ekipman ve Özel Ders kalemleri veli Market&apos;inde görünür.
          Aidat her sporcunun aylık ücretinden, Harcırah her müsabaka için ayrı girilir. Kıyafet ve ekipmanda 📷 kutusuna dokunup ürün görseli yükleyebilirsiniz. Stok adetleri <Link href="/panel/stok" className="font-medium text-brand-600 underline">Stok</Link> sayfasından depo bazında girilir.
        </p>
        {saved && <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800">Fiyatlar kaydedildi.</p>}
      </div>

      <form action={saveCatalogPrices} className="space-y-6">
        {CATEGORIES.filter((c) => c.key !== "AIDAT" && c.key !== "HARCIRAH" && c.key !== "GECMIS").map((c) => (
          <section key={c.key} className="card">
            <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
              <span className="text-brand-600">{Icons[CATEGORY_ICON[c.key]]}</span>{c.label}
            </h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {items.filter((i) => i.category === c.key && i.name !== OTHER_ITEM).map((i) => (
                <div key={i.id} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3">
                  {c.key === "KIYAFET" || c.key === "EKIPMAN" ? (
                    <Link href={`/panel/fiyatlar/${i.id}`} title="Görsel" className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 text-xl">
                      {i.imageVersion ? <ItemImage item={i} className="h-12 w-12 !p-0.5" /> : "📷"}
                    </Link>
                  ) : null}
                  <span className="flex-1 font-medium">
                    {i.name}
                    {stock.has(i.id) && <Link href="/panel/stok" className="ml-2 align-middle"><StockBadge available={stock.get(i.id)!.available} /></Link>}
                  </span>
                  <input type="hidden" name={`orig_${i.id}`} value={i.price?.toString() ?? ""} />
                  <input name={`price_${i.id}`} defaultValue={i.price?.toString() ?? ""} inputMode="decimal"
                    placeholder="Fiyat" className="input h-11 w-32 text-right" aria-label={`${i.name} fiyatı`} />
                  <span className="text-sm text-slate-500">TL</span>
                  <button formAction={removeCatalogItem.bind(null, i.id)} className="text-xs text-slate-400 hover:text-accent-500" title="Listeden kaldır">✕</button>
                </div>
              ))}
            </div>
          </section>
        ))}
        <div className="sticky bottom-4">
          <button className="btn-primary h-14 w-full rounded-2xl text-lg shadow-lg">Fiyatları Kaydet</button>
        </div>
      </form>

      <form action={addCatalogItem} className="card flex flex-wrap items-end gap-3">
        <div>
          <label className="label">Kategori</label>
          <select name="category" className="input h-11 w-40">
            <option value="KIYAFET">Kıyafet</option>
            <option value="EKIPMAN">Ekipman</option>
            <option value="OZEL_DERS">Özel Ders</option>
          </select>
        </div>
        <div className="flex-1"><label className="label">Yeni ürün adı</label><input name="name" required className="input h-11" /></div>
        <div><label className="label">Fiyat (TL)</label><input name="price" inputMode="decimal" className="input h-11 w-32" /></div>
        <button className="btn-secondary h-11">Ürün ekle</button>
      </form>
    </div>
  );
}
