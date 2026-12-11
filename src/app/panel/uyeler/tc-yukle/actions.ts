"use server";

import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { isValidTc, nameKey } from "@/lib/tc";

export type TcRow = { line: string; name: string; status: "ok" | "same" | "change" | "nomatch" | "many" | "empty" | "invalid" | "dup" | "taken"; memberId?: string; memberName?: string; fuzzy?: boolean; oldTc?: string; newTc?: string; takenBy?: string };
export type TcState = { rows?: TcRow[]; saved?: number; missing?: { id: string; name: string }[] };

/** Listeyi (AD SOYAD <tab> TC) çözer, sporcularla eşleştirir; mode=kaydet ise uygun satırları yazar. TC'ler hiçbir yere loglanmaz. */
export async function tcBulk(_prev: TcState, formData: FormData): Promise<TcState> {
  const user = await requireUser(["ADMIN"]);
  const text = String(formData.get("liste") ?? "");
  const save = formData.get("mode") === "kaydet";
  const members = await db.member.findMany({ where: { clubId: user.clubId }, select: { id: true, firstName: true, lastName: true, nationalId: true } });
  const byKey = new Map<string, typeof members>();
  for (const m of members) {
    const k = nameKey(`${m.firstName} ${m.lastName}`);
    byKey.set(k, [...(byKey.get(k) ?? []), m]);
  }
  const parsed = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((line) => {
    const m = line.match(/^(.*?)[\s;,]*(\d[\d\s]*)?$/);
    return { line, name: (m?.[1] ?? line).trim(), tc: (m?.[2] ?? "").replace(/\s/g, "") };
  });
  const tcCount = new Map<string, number>();
  for (const p of parsed) if (p.tc) tcCount.set(p.tc, (tcCount.get(p.tc) ?? 0) + 1);
  const rows: (TcRow & { tc: string })[] = parsed.map((p) => {
    let hits = byKey.get(nameKey(p.name)) ?? [];
    let fuzzy = false;
    if (hits.length === 0) {
      // Benzer isim: soyadı aynı ve ad kelimelerinden biri ortak (ör. "KEREM TOKER" → "AHMET KEREM TOKER").
      const words = nameKey(p.name).split(" ");
      const last = words.at(-1) ?? "";
      const cand = members.filter((m) => {
        const mw = nameKey(`${m.firstName} ${m.lastName}`).split(" ");
        return mw.at(-1) === last && words.slice(0, -1).some((w) => mw.slice(0, -1).includes(w));
      });
      if (cand.length === 1) { hits = cand; fuzzy = true; }
    }
    const base = { line: p.name, name: p.name, tc: p.tc, fuzzy, memberId: hits[0]?.id, memberName: hits[0] ? `${hits[0].firstName} ${hits[0].lastName}` : undefined };
    if (hits.length === 0) return { ...base, status: "nomatch" as const };
    if (hits.length > 1) return { ...base, status: "many" as const };
    if (!p.tc) return { ...base, status: "empty" as const };
    if (!isValidTc(p.tc)) return { ...base, status: "invalid" as const };
    if ((tcCount.get(p.tc) ?? 0) > 1) return { ...base, status: "dup" as const };
    const owner = members.find((m) => m.nationalId === p.tc && m.id !== hits[0].id);
    if (owner) return { ...base, status: "taken" as const, takenBy: `${owner.firstName} ${owner.lastName}` };
    const cur = hits[0].nationalId;
    return { ...base, status: cur === p.tc ? ("same" as const) : cur ? ("change" as const) : ("ok" as const) };
  });
  let saved = 0;
  if (save) {
    for (const r of rows) if ((r.status === "ok" || r.status === "change") && r.memberId) {
      await db.member.update({ where: { id: r.memberId }, data: { nationalId: r.tc } });
      saved++;
    }
  }
  const matched = new Set(rows.map((r) => r.memberId).filter(Boolean));
  const missing = (await db.member.findMany({ where: { clubId: user.clubId, status: "ACTIVE" }, select: { id: true, firstName: true, lastName: true, nationalId: true }, orderBy: { firstName: "asc" } }))
    .filter((m) => !matched.has(m.id) && !m.nationalId).map((m) => ({ id: m.id, name: `${m.firstName} ${m.lastName}` }));
  return { rows: rows.map((x) => { const cur = members.find((m) => m.id === x.memberId)?.nationalId ?? undefined;
    const r: TcRow = { line: x.line, name: x.name, status: x.status, memberId: x.memberId, memberName: x.memberName, fuzzy: x.fuzzy, takenBy: x.takenBy, ...(x.status === "change" || x.status === "taken" ? { oldTc: cur, newTc: x.tc } : {}) }; return save && (r.status === "ok" || r.status === "change") ? { ...r, status: "same" as const } : r; }), saved: save ? saved : undefined, missing };
}
