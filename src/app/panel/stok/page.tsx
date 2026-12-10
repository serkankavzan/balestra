import type { Metadata } from "next";
import Link from "next/link";
import { requireUser, STAFF_ROLES } from "@/lib/auth";
import { db } from "@/lib/db";
import { getCatalog } from "@/lib/catalog-server";
import { CATEGORIES, OTHER_ITEM } from "@/lib/catalog";
import { getStock, stockNoteText, WAREHOUSES } from "@/lib/stock";
import { ItemImage } from "@/components/item-image";
import { SubmitButton } from "@/components/submit-button";
import { addStockEntry, saveStock } from "../actions";

export const metadata: Metadata = { title: "Stok" };

export default async function StockPage({ searchParams }: PageProps<"/panel/stok">) {
  const user = await requireUser(STAFF_ROLES);
  const sp = await searchParams;
  const items = (await getCatalog(user.clubId)).filter(
    (i) => (i.category === "KIYAFET" || i.category === "EKIPMAN") && i.name !== OTHER_ITEM && i.active,
  );
  const stock = await getStock(items.map((i) => i.id));
  const [pending, sold] = await Promise.all([
    db.invoice.findMany({
      where: { clubId: user.clubId, status: "OPEN", itemId: { in: items.map((i) => i.id) } },
      include: { member: { select: { firstName: true, lastName: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    db.invoice.findMany({
      where: { clubId: user.clubId, status: "PAID", stockApplied: true },
      include: { member: { select: { firstName: true, lastName: true } } },
      orderBy: { paidAt: "desc" },
      take: 30,
    }),
  ]);
  const itemName = (id: string | null) => items.find((i) => i.id === id)?.name ?? "";
  const added = typeof sp.eklendi === "string" ? sp.eklendi : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Stok</h1>
        <p className="text-sm text-slate-500">
          Kıyafet ve ekipman stoku depo bazında. Depoları yalnız yönetim görür; veli ve antrenör tek bir toplam adet görür.
          Veli sipariş verince adet hemen &quot;ödeme bekleyen&quot; olarak ayrılır, ödeme onaylanınca stoktan düşer
          (önce sporcunun şubesinin deposundan, yetmezse diğer depolardan, en son Klotho Depo&apos;dan).
          Bir ürüne hiç adet girilmezse stok takibi yapılmaz, Market&apos;te sınırsız görünür.
        </p>
        {sp.kaydedildi === "1" && <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800">Stoklar kaydedildi.</p>}
        {added && <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800">Stok girişi yapıldı: {added}</p>}
        {sp.hata === "1" && <p className="mt-3 rounded-xl bg-rose-50 p-3 text-sm font-medium text-rose-800">Ürün, depo ve adedi kontrol edin.</p>}
      </div>

      <form action={addStockEntry} className="card space-y-3">
        <h2 className="text-lg font-semibold">📦 Stok Girişi</h2>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end">
          <div>
            <label className="label">Ürün</label>
            <select name="itemId" required className="input h-12">
              {CATEGORIES.filter((c) => c.key === "KIYAFET" || c.key === "EKIPMAN").map((c) => (
                <optgroup key={c.key} label={c.label}>
                  {items.filter((i) => i.category === c.key).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                </optgroup>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Depo</label>
            <select name="warehouse" required className="input h-12">
              {WAREHOUSES.map((w) => <option key={w.key} value={w.key}>{w.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Adet (çıkış için eksi)</label>
            <input name="quantity" type="number" required defaultValue={1} min={-100000} max={100000} className="input h-12 w-32 text-right" />
          </div>
          <SubmitButton className="btn-primary h-12" pendingText="Ekleniyor…">Stoka Ekle</SubmitButton>
        </div>
      </form>

      <form action={saveStock} className="space-y-6">
        {CATEGORIES.filter((c) => c.key === "KIYAFET" || c.key === "EKIPMAN").map((c) => (
          <section key={c.key} className="card">
            <h2 className="mb-3 text-lg font-semibold">{c.label}</h2>
            <div className="grid gap-3 lg:grid-cols-2">
              {items.filter((i) => i.category === c.key).map((i) => {
                const s = stock.get(i.id);
                return (
                  <div key={i.id} className="rounded-xl border border-slate-200 p-3">
                    <div className="mb-2 flex items-center gap-3">
                      {i.imageVersion ? <ItemImage item={i} className="h-10 w-10 !p-0.5" /> : null}
                      <span className="flex-1 font-medium">{i.name}</span>
                      {s ? (
                        <span className="text-right text-sm">
                          <b className={s.available === 0 ? "text-rose-600" : "text-emerald-700"}>{s.available} satılabilir</b>
                          <span className="block text-xs text-slate-500">
                            Depolarda {s.total}{s.reserved ? ` · ${s.reserved} ödeme bekliyor` : ""}
                          </span>
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">Stok takibi yok</span>
                      )}
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {WAREHOUSES.map((w) => {
                        const v = s?.byWarehouse[w.key];
                        return (
                          <label key={w.key} className="text-center text-[11px] leading-tight text-slate-500">
                            {w.label.replace("Balestra ", "")}
                            <input type="hidden" name={`orig_${i.id}_${w.key}`} value={v ?? ""} />
                            <input name={`stock_${i.id}_${w.key}`} defaultValue={v ?? ""} type="number" min={0} inputMode="numeric"
                              placeholder="–" className="input mt-1 h-10 text-center text-base" aria-label={`${i.name} ${w.label}`} />
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
        <div className="sticky bottom-4">
          <SubmitButton className="btn-primary h-14 w-full rounded-2xl text-lg shadow-lg" pendingText="Kaydediliyor…">Stokları Kaydet</SubmitButton>
        </div>
      </form>

      <section className="card">
        <h2 className="mb-3 text-lg font-semibold">Ödeme bekleyen siparişler (stoktan ayrıldı)</h2>
        {pending.length === 0 ? <p className="text-sm text-slate-500">Yok.</p> : (
          <ul className="divide-y divide-slate-100 text-sm">
            {pending.map((p) => (
              <li key={p.id} className="flex flex-wrap justify-between gap-2 py-2">
                <Link href={`/panel/uyeler/${p.memberId}`} className="font-medium hover:underline">{p.member.firstName} {p.member.lastName}</Link>
                <span>{itemName(p.itemId)} × {p.quantity ?? 1}</span>
                <span className="text-slate-500">{p.createdAt.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" })}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2 className="mb-3 text-lg font-semibold">Son satışlar (hangi depodan düştü)</h2>
        {sold.length === 0 ? <p className="text-sm text-slate-500">Henüz yok.</p> : (
          <ul className="divide-y divide-slate-100 text-sm">
            {sold.map((p) => (
              <li key={p.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span className="font-medium">{p.member.firstName} {p.member.lastName}</span>
                <span>{itemName(p.itemId) || p.description} × {p.quantity ?? 1}</span>
                <span className="text-slate-500">{stockNoteText(p.stockNote) || "Takipsiz / stok yoktu"}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
