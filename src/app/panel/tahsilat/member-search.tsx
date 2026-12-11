"use client";

import { useMemo, useState } from "react";
import { cityColor } from "@/lib/branch-color";

type M = { id: string; name: string; branch: string; group: string; balance: number };
const norm = (t: string) => t.toLocaleLowerCase("tr").normalize("NFD").replace(/[̀-ͯ]/g, "");
const tl = (k: number) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(Math.abs(k) / 100);

/** Sporcu seçimi: ad/soyad veya grup ile ara; bakiyesi yanında görünür. */
export function MemberSearch({ members, initial, query, base = "/panel/tahsilat", accent = "hover:border-emerald-600" }: { members: M[]; initial?: string; query: string; base?: string; accent?: string }) {
  const [q, setQ] = useState(initial ?? "");
  const shown = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean);
    return members.filter((m) => words.every((w) => norm(`${m.name} ${m.group} ${m.branch}`).includes(w))).slice(0, 60);
  }, [members, q]);
  return (
    <div className="space-y-2">
      <input value={q} onChange={(e) => setQ(e.target.value)} autoFocus placeholder="Sporcu adı veya soyadı yazın" className="input h-11 text-base" />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {shown.map((m) => {
          const c = cityColor(m.branch);
          return (
            <a key={m.id} href={`${base}?sporcu=${m.id}${query}`}
              className={`flex h-[4.25rem] flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white px-3 py-2 shadow-sm transition hover:shadow ${accent}`}>
              <span className="flex items-start justify-between gap-2">
                <b className="truncate text-sm leading-tight text-slate-900" title={m.name}>{m.name}</b>
                <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${c.solid}`} />
              </span>
              <span className="flex items-end justify-between gap-2">
                <span className={`truncate text-[11px] font-medium ${c.text}`}>{m.group || m.branch}</span>
                <span className={`w-[8.5rem] shrink-0 whitespace-nowrap rounded-lg px-2 py-0.5 text-center text-xs font-bold ${m.balance < 0 ? "bg-rose-50 text-rose-700 ring-1 ring-rose-200" : m.balance > 0 ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200" : "bg-slate-50 text-slate-500 ring-1 ring-slate-200"}`}>
                  {m.balance < 0 ? `Borç ${tl(m.balance)}` : m.balance > 0 ? `Alacak ${tl(m.balance)}` : `Bakiye ${tl(0)}`}
                </span>
              </span>
            </a>
          );
        })}
      </div>
    </div>
  );
}
