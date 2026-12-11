"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { matchesQuery } from "@/lib/search";
import { MemberAvatar } from "@/components/member-avatar";

export type SearchMember = { id: string; firstName: string; lastName: string; photoVersion: number; branch: string; group: string | null; guardians: string[]; active: boolean };

/** Ana ekrandaki canlı sporcu/veli arama (Serkan 2026-12-11): her harfte sonuçlar daralır, listeden seçilir. */
export function MemberSearch({ members }: { members: SearchMember[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const hits = useMemo(() => {
    if (!q.trim()) return [];
    return members
      .filter((m) => matchesQuery(`${m.firstName} ${m.lastName} ${m.guardians.join(" ")}`, q))
      .sort((a, b) => Number(b.active) - Number(a.active) || `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`, "tr"))
      .slice(0, 12);
  }, [q, members]);
  const go = (id: string) => router.push(`/panel/uyeler/${id}`);
  return (
    <div ref={box} className="relative" onBlur={(e) => { if (!box.current?.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (hits[sel]) go(hits[sel].id); else if (q.trim()) router.push(`/panel/uyeler?q=${encodeURIComponent(q.trim())}`); }}>
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); setSel(0); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(s + 1, hits.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
            if (e.key === "Escape") setOpen(false);
          }}
          className="input h-14 flex-1 rounded-2xl px-5 text-base"
          placeholder="Sporcu veya veli adı yaz, bul…"
          aria-label="Sporcu veya veli ara"
          autoComplete="off"
        />
      </form>
      {open && q.trim() && (
        <div className="absolute left-0 right-0 top-16 z-30 max-h-[60vh] overflow-auto rounded-2xl bg-white p-1 shadow-xl ring-1 ring-slate-200">
          {hits.length === 0 ? (
            <p className="p-4 text-slate-500">&quot;{q}&quot; ile eşleşen sporcu ya da veli yok.</p>
          ) : hits.map((m, i) => {
            const viaParent = !matchesQuery(`${m.firstName} ${m.lastName}`, q);
            return (
              <button key={m.id} type="button" onMouseEnter={() => setSel(i)} onClick={() => go(m.id)}
                className={`flex w-full items-center gap-3 rounded-xl p-2 text-left ${i === sel ? "bg-brand-50" : ""}`}>
                <MemberAvatar member={m} size={40} branch={m.branch} />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-slate-900">{m.firstName} {m.lastName}{!m.active && <span className="ml-2 text-xs font-normal text-slate-500">(pasif)</span>}</span>
                  <span className="block truncate text-xs text-slate-500">{m.branch}{m.group ? ` · ${m.group}` : ""}{viaParent && m.guardians.length ? ` · Veli: ${m.guardians.join(", ")}` : ""}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
