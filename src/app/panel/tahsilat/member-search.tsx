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
      <input value={q} onChange={(e) => setQ(e.target.value)} autoFocus placeholder="Sporcu adı veya soyadı yazın" className="input h-14 text-lg" />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((m) => (
          <a key={m.id} href={`${base}?sporcu=${m.id}${query}`} className={`flex items-center gap-3 rounded-xl border-2 border-slate-200 bg-white px-3 py-3 ${accent}`}>
            <span className="flex-1 leading-tight">
              <b className="block">{m.name}</b>
              <span className={`text-xs ${cityColor(m.branch).text}`}>{m.group || m.branch}</span>
            </span>
            {m.balance !== 0 && (
              <span className={`rounded-full px-2.5 py-0.5 text-sm font-semibold ${m.balance < 0 ? "bg-rose-100 text-rose-800" : "bg-emerald-100 text-emerald-800"}`}>
                {m.balance < 0 ? "−" : "+"}{tl(m.balance)}
              </span>
            )}
          </a>
        ))}
      </div>
    </div>
  );
}
