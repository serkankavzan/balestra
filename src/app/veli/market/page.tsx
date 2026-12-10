import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getCatalog } from "@/lib/catalog-server";
import { CATEGORIES, CATEGORY_ICON, MARKET_CATEGORIES } from "@/lib/catalog";
import { Icons } from "@/components/action-tile";
import { money } from "@/components/format";
import { ItemImage } from "@/components/item-image";
import { StockBadge } from "@/components/stock-badge";
import { getStock } from "@/lib/stock";

export const metadata: Metadata = { title: "Market" };

const color: Record<string, string> = {
  OZEL_DERS: "bg-linear-to-br from-sky-500 to-brand-700",
  KIYAFET: "bg-linear-to-br from-rose-500 to-red-700",
  EKIPMAN: "bg-linear-to-br from-amber-400 to-orange-600",
};

export default async function MarketPage({ searchParams }: PageProps<"/veli/market">) {
  const user = await requireUser(["PARENT"]);
  const sel = (await searchParams).kategori;
  const items = (await getCatalog(user.clubId)).filter((i) => i.price && MARKET_CATEGORIES.includes(i.category as never));
  const cats = CATEGORIES.filter((c) => MARKET_CATEGORIES.includes(c.key));
  const active = cats.find((c) => c.key === sel);
  const stock = await getStock(items.map((i) => i.id));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">Market</h1>
        <p className="text-sm text-slate-500">Kulüp kıyafeti, eskrim ekipmanı ve özel ders paketleri.</p>
      </div>

      {!active ? (
        <div className="grid gap-3">
          {cats.map((c) => {
            const n = items.filter((i) => i.category === c.key).length;
            return (
              <Link key={c.key} href={`/veli/market?kategori=${c.key}`}
                className={`flex min-h-28 items-center gap-4 rounded-2xl p-5 text-white shadow-sm active:scale-[0.98] ${color[c.key]}`}>
                <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15 [&_svg]:h-9 [&_svg]:w-9">{Icons[CATEGORY_ICON[c.key]]}</span>
                <span className="flex-1">
                  <b className="block text-xl">{c.label}</b>
                  <span className="text-sm text-white/80">{n ? `${n} ürün` : "Yakında"}</span>
                </span>
                <span className="text-3xl text-white/70">›</span>
              </Link>
            );
          })}
        </div>
      ) : (
      <>
      <div className="grid grid-cols-3 gap-2">
        {cats.map((c) => (
          <Link key={c.key} href={active.key === c.key ? "/veli/market" : `/veli/market?kategori=${c.key}`}
            className={`flex flex-col items-center gap-1 rounded-2xl p-3 text-center text-white shadow-sm ${color[c.key]} ${active.key !== c.key ? "opacity-60 saturate-50" : ""} ${active.key === c.key ? "ring-4 ring-offset-2 ring-slate-300" : ""}`}>
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15">{Icons[CATEGORY_ICON[c.key]]}</span>
            <b className="text-sm">{c.label}</b>
          </Link>
        ))}
      </div>

      {items.length === 0 ? (
        <div className="card text-center text-sm text-slate-500">Market yakında açılacak.</div>
      ) : (
        cats.filter((c) => c.key === active.key).map((c) => {
          const list = items.filter((i) => i.category === c.key);
          if (list.length === 0) return null;
          return (
            <section key={c.key}>
              <h2 className="mb-2 font-semibold">{c.label}</h2>
              <div className="grid grid-cols-2 gap-2">
                {c.key === "OZEL_DERS" && list.map((i, idx) => (
                  <Link key={i.id} href={`/veli/market/${i.id}`} className={`flex aspect-square flex-col items-center justify-center gap-2 rounded-2xl p-3 ${idx % 2 === 0 ? "bg-emerald-600" : "bg-brand-600"} text-center text-white shadow-sm active:scale-[0.98]`}>
                    <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15">{Icons.lesson}</span>
                    <b className="text-lg leading-tight">{i.name}</b>
                    <span className="text-xl font-bold">{money(i.price!)}</span>
                  </Link>
                ))}
                {c.key !== "OZEL_DERS" && list.map((i) => (
                  <Link key={i.id} href={`/veli/market/${i.id}`} className="card flex flex-col justify-between gap-2 p-3 active:scale-[0.98]">
                    {i.imageVersion ? (
                      <ItemImage item={i} className="aspect-square w-full rounded-lg ring-1 ring-slate-100" />
                    ) : (
                      <span className="flex aspect-square w-full items-center justify-center rounded-lg bg-slate-50 text-brand-600">{Icons[CATEGORY_ICON[c.key]]}</span>
                    )}
                    <b className="text-sm leading-tight">{i.name}</b>
                    <span className="font-semibold text-emerald-700">{money(i.price!)}</span>
                    <StockBadge available={stock.get(i.id)?.available} className="self-start" />
                  </Link>
                ))}
              </div>
            </section>
          );
        })
      )}
      </>
      )}
    </div>
  );
}
