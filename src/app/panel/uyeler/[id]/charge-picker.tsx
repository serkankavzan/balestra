"use client";

import { useActionState, useState } from "react";
import { addCharge, type ChargeState } from "../../actions";
import { CATEGORIES, CATEGORY_ICON, OTHER_ITEM, type CategoryKey } from "@/lib/catalog";
import { Icons } from "@/components/action-tile";

type Item = { category: string; name: string; price: string | null };

const tileColor: Record<string, string> = {
  blue: "bg-brand-600 hover:bg-brand-700",
  amber: "bg-amber-500 hover:bg-amber-600",
  violet: "bg-violet-600 hover:bg-violet-700",
  teal: "bg-teal-600 hover:bg-teal-700",
  slate: "bg-slate-700 hover:bg-slate-800",
  red: "bg-rose-700 hover:bg-rose-800",
};

const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const trAmount = (v: string | null) => (v ? Number(v).toLocaleString("tr-TR", { minimumFractionDigits: 2 }) : "");

export function ChargePicker({ memberId, items, monthlyFee, year, month }: {
  memberId: string;
  items: Item[];
  monthlyFee: string | null;
  year: number;
  month: number;
}) {
  const [cat, setCat] = useState<CategoryKey | null>(null);
  const [item, setItem] = useState<Item | null>(null);
  const [qty, setQty] = useState(1);
  const [state, action, pending] = useActionState<ChargeState, FormData>(async (p, f) => {
    const r = await addCharge(p, f);
    if (r.ok) { setCat(null); setItem(null); setQty(1); }
    return r;
  }, {});
  const today = new Date().toISOString().slice(0, 10);
  const category = CATEGORIES.find((c) => c.key === cat);
  const list = items.filter((i) => i.category === cat);
  const needsItem = cat === "KIYAFET" || cat === "EKIPMAN" || cat === "OZEL_DERS";
  const unitPrice = item?.price ? Number(item.price) : null;
  const suggested = cat === "AIDAT" ? trAmount(monthlyFee) : unitPrice ? trAmount(String(unitPrice * qty)) : "";

  return (
    <section className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-bold text-slate-800">+ Borç Ekle</h3>
        {cat && <button type="button" onClick={() => { setCat(null); setItem(null); }} className="text-sm text-brand-600">← Kategoriler</button>}
      </div>
      {state.ok && !cat && <p className="mb-3 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800">{state.ok}</p>}

      {!cat && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {CATEGORIES.map((c) => (
            <button key={c.key} type="button" onClick={() => setCat(c.key)}
              className={`flex h-9 items-center gap-2 rounded-lg px-2.5 text-left text-white transition active:scale-[0.98] ${tileColor[c.color]}`}>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white/15 [&>svg]:h-4 [&>svg]:w-4">{Icons[CATEGORY_ICON[c.key]]}</span>
              <b className="truncate whitespace-nowrap text-[13px]">{c.label}</b>
            </button>
          ))}
        </div>
      )}

      {cat && needsItem && !item && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {list.map((i) => (
            <button key={i.name} type="button" onClick={() => setItem(i)}
              className="rounded-xl border-2 border-slate-200 p-3 text-left hover:border-brand-600 hover:bg-brand-50">
              <b className="block text-sm">{i.name}</b>
              <span className="text-xs text-slate-500">{i.price ? `${trAmount(i.price)} TL` : i.name === OTHER_ITEM ? "Adını sen yaz" : "Fiyat girilmedi"}</span>
            </button>
          ))}
        </div>
      )}

      {cat && (!needsItem || item) && (
        <form action={action} key={`${cat}-${item?.name}-${qty}`} className="grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="memberId" value={memberId} />
          <input type="hidden" name="category" value={cat} />
          {item && <input type="hidden" name="item" value={item.name} />}
          <p className="sm:col-span-2 text-base font-semibold">{category?.label}{item && item.name !== OTHER_ITEM && ` · ${item.name}`}</p>

          {cat === "AIDAT" && (
            <div>
              <label className="label">Ay</label>
              <select name="period" defaultValue={`${year}-${String(month).padStart(2, "0")}`} className="input h-9 text-base">
                {[year, year + 1].flatMap((y) => MONTHS.map((m, idx) => {
                  const v = `${y}-${String(idx + 1).padStart(2, "0")}`;
                  return <option key={v} value={v}>{m} {y}</option>;
                }))}
              </select>
            </div>
          )}
          {cat === "GECMIS" && (
            <div className="sm:col-span-2">
              <label className="label">Not (isteğe bağlı)</label>
              <input name="text" placeholder="Örn. 2026 aidat borcu" className="input h-9 text-base" />
            </div>
          )}
          {cat === "HARCIRAH" && (
            <div className="sm:col-span-2">
              <label className="label">Müsabaka adı *</label>
              <input name="text" required placeholder="Örn. Türkiye Şampiyonası – Konya" className="input h-9 text-base" />
            </div>
          )}
          {item?.name === OTHER_ITEM && (
            <div className="sm:col-span-2">
              <label className="label">Ürün adı *</label>
              <input name="text" required className="input h-9 text-base" />
            </div>
          )}
          {(cat === "KIYAFET" || cat === "EKIPMAN") && (
            <div>
              <label className="label">Adet</label>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setQty(Math.max(1, qty - 1))} className="btn-secondary h-9 w-10 text-lg">−</button>
                <input name="quantity" value={qty} readOnly className="input h-9 w-16 text-center text-base" />
                <button type="button" onClick={() => setQty(qty + 1)} className="btn-secondary h-9 w-10 text-lg">+</button>
              </div>
            </div>
          )}
          <div>
            <label className="label">Tutar (TL) *</label>
            <input name="amount" required inputMode="decimal" defaultValue={suggested} placeholder="0,00" className="input h-9 text-base" />
          </div>
          <div>
            <label className="label">Son ödeme günü</label>
            <input name="dueDate" type="date" defaultValue={today} className="input h-9 text-base" />
          </div>
          {state.error && <p className="sm:col-span-2 text-sm font-medium text-accent-500">{state.error}</p>}
          <button disabled={pending} className="btn-primary h-10 rounded-lg text-sm sm:col-span-2">
            {pending ? "Ekleniyor…" : "Borcu Ekle"}
          </button>
        </form>
      )}
    </section>
  );
}
