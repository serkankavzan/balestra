"use client";

import { useActionState, useMemo, useState } from "react";
import { startPayment, type PayState } from "../actions";

type Item = { id: string; child: string; label: string; amount: number; dueDate: string; overdue: boolean };

const fmt = (kurus: number) =>
  new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(kurus / 100);

export function PayForm({ items }: { items: Item[] }) {
  const [selected, setSelected] = useState<Set<string>>(() => new Set(items.map((i) => i.id)));
  const [state, action, pending] = useActionState<PayState, FormData>(startPayment, {});
  const total = useMemo(() => items.filter((i) => selected.has(i.id)).reduce((a, i) => a + i.amount, 0), [items, selected]);
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const byChild = new Map<string, Item[]>();
  for (const i of items) byChild.set(i.child, [...(byChild.get(i.child) ?? []), i]);

  return (
    <form action={action} className="space-y-4">
      {[...byChild.entries()].map(([child, list]) => (
        <section key={child} className="card p-0">
          <h2 className="border-b border-slate-100 px-4 py-3 font-semibold">{child}</h2>
          <ul>
            {list.map((i) => (
              <li key={i.id}>
                <label className="flex cursor-pointer items-center gap-3 px-4 py-3">
                  <input type="checkbox" name="invoiceId" value={i.id} checked={selected.has(i.id)} onChange={() => toggle(i.id)} className="h-5 w-5 accent-brand-600" />
                  <span className="flex-1 text-sm">
                    {i.label}
                    <span className={`block text-xs ${i.overdue ? "font-medium text-accent-500" : "text-slate-500"}`}>
                      {i.overdue ? "Gecikmiş · " : ""}Son gün {i.dueDate}
                    </span>
                  </span>
                  <span className="font-semibold">{fmt(i.amount)}</span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {state.error && <p className="rounded-lg bg-red-50 p-3 text-sm text-accent-500">{state.error}</p>}

      <div className="sticky bottom-16 rounded-xl bg-white p-4 shadow-lg ring-1 ring-slate-200">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-sm text-slate-600">Ödenecek toplam</span>
          <span className="text-xl font-bold">{fmt(total)}</span>
        </div>
        <button className="btn-primary w-full py-3 text-base" disabled={pending || total === 0}>
          {pending ? "Ödeme sayfası açılıyor…" : "Kartla öde"}
        </button>
        <p className="mt-2 text-center text-xs text-slate-500">Ödemeniz güvenli ödeme sayfasında 3D Secure ile alınır.</p>
      </div>
    </form>
  );
}
