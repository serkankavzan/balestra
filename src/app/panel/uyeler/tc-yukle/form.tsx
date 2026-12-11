"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { tcBulk, type TcRow, type TcState } from "./actions";

const LABEL: Record<TcRow["status"], { t: string; c: string }> = {
  ok: { t: "Eklenecek", c: "bg-emerald-100 text-emerald-800" },
  change: { t: "Değişecek (eski TC farklı)", c: "bg-amber-100 text-amber-800" },
  same: { t: "✓ Sistemde kayıtlı", c: "bg-slate-100 text-slate-700" },
  nomatch: { t: "Sporcu bulunamadı", c: "bg-rose-100 text-rose-700" },
  many: { t: "Aynı isimde birden çok sporcu", c: "bg-rose-100 text-rose-700" },
  empty: { t: "TC yazılmamış", c: "bg-rose-100 text-rose-700" },
  invalid: { t: "TC geçersiz (hane kontrolü tutmuyor)", c: "bg-rose-100 text-rose-700" },
  dup: { t: "Aynı TC listede birden çok kez", c: "bg-rose-100 text-rose-700" },
  taken: { t: "Bu TC sistemde başka sporcuda", c: "bg-rose-100 text-rose-700" },
};

/** Luca "GidenAlıcı" vb. Excel: ilk sayfanın A (ad) ve B (TC) sütunlarını "AD<TAB>TC" satırlarına çevirir. */
async function xlsxToText(file: File) {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const ssXml = (await zip.file("xl/sharedStrings.xml")?.async("string")) ?? "";
  const dec = (t: string) => t.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
  const ss = [...ssXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => dec(m[1]));
  const sheet = (await zip.file("xl/worksheets/sheet1.xml")?.async("string")) ?? "";
  const lines: string[] = [];
  for (const row of sheet.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const cell: Record<string, string> = {};
    for (const c of row[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const body = c[3] ?? "";
      const v = body.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? body.match(/<t[^>]*>([\s\S]*?)<\/t>/)?.[1] ?? "";
      cell[c[1]] = /t="s"/.test(c[2]) ? (ss[Number(v)] ?? "") : dec(v);
    }
    const name = (cell.A ?? "").trim();
    const tc = (cell.B ?? "").replace(/\D/g, "");
    if (name && /^\d{10,11}$/.test(tc)) lines.push(`${name}\t${tc}`);
  }
  return lines.join("\n");
}

export function TcBulkForm() {
  const [state, action, pending] = useActionState<TcState, FormData>(tcBulk, {});
  const [text, setText] = useState("");
  const rows = state.rows ?? [];
  const toSave = rows.filter((r) => r.status === "ok" || r.status === "change").length;
  const problems = rows.filter((r) => !["ok", "change", "same", "nomatch"].includes(r.status));
  const order = (r: TcRow) => (r.oldTc ? 0 : problems.includes(r) ? 1 : r.status === "ok" ? 2 : r.status === "same" ? 3 : 4);
  return (
    <form action={action} className="space-y-4">
      <div className="card space-y-2">
        <label className="label">Liste (her satırda: AD SOYAD ve TC; Excel&apos;den kopyalayıp yapıştırabilirsiniz)</label>
        <label className="flex cursor-pointer items-center gap-2 rounded-xl border-2 border-dashed border-slate-300 p-3 text-sm font-semibold text-slate-600">
          📄 Ya da Excel dosyası seçin (ör. Luca &quot;Giden Alıcı&quot; listesi: A = ad soyad, B = TC)
          <input type="file" accept=".xlsx" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setText(await xlsxToText(f)); }} />
        </label>
        <textarea name="liste" rows={10} value={text} onChange={(e) => setText(e.target.value)} className="input min-h-48 font-mono text-sm" placeholder={"AD SOYAD\t12345678901"} />
        <div className="flex flex-wrap gap-2">
          <button name="mode" value="kontrol" disabled={pending} className="btn-secondary h-12 px-5">🔍 Kontrol et</button>
          {toSave > 0 && <button name="mode" value="kaydet" disabled={pending} className="h-12 rounded-xl bg-emerald-600 px-5 font-semibold text-white">💾 {toSave} sporcuya kaydet</button>}
        </div>
      </div>
      {state.saved != null && <p className="rounded-xl bg-emerald-50 p-3 font-semibold text-emerald-800">✓ {state.saved} sporcunun TC&apos;si kaydedildi.</p>}
      {rows.length > 0 && (
        <div className="card space-y-2">
          <h2 className="text-lg font-semibold">{rows.length} satır · {toSave} kaydedilecek ({rows.filter((r) => r.status === "change").length} değişecek) · {problems.length} sorunlu · {rows.filter((r) => r.status === "nomatch").length} sporcu değil / bulunamadı</h2>
          <table className="table">
            <thead><tr><th>Listedeki ad</th><th>Sistemdeki sporcu</th><th>Bizdeki TC</th><th>Listedeki TC</th><th>Durum</th></tr></thead>
            <tbody>
              {[...rows].sort((a, b) => order(a) - order(b)).map((r, i) => (
                <tr key={i}>
                  <td>{r.name}</td>
                  <td>{r.memberId ? <><Link href={`/panel/uyeler/${r.memberId}`}>{r.memberName}</Link>{r.fuzzy && <span className="ml-2 rounded-full bg-amber-100 px-2 text-xs font-semibold text-amber-800">benzer isim, kontrol edin</span>}</> : "—"}</td>
                  <td className="font-mono text-sm">{r.oldTc ?? ""}</td>
                  <td className="font-mono text-sm">{r.newTc ?? ""}</td>
                  <td><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${r.status === "same" && r.oldTc ? "bg-emerald-100 text-emerald-800" : LABEL[r.status].c}`}>{r.status === "same" && r.oldTc ? "✓ Değiştirildi" : LABEL[r.status].t}</span>{r.takenBy && <span className="ml-1 text-xs text-slate-500">({r.takenBy})</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {state.missing && state.missing.length > 0 && (
        <div className="card space-y-2">
          <h2 className="font-semibold">Listede olmayan, TC&apos;si de girilmemiş aktif sporcular ({state.missing.length})</h2>
          <div className="flex flex-wrap gap-2">{state.missing.map((m) => <Link key={m.id} href={`/panel/uyeler/${m.id}`} className="rounded-full bg-slate-100 px-3 py-1 text-sm">{m.name}</Link>)}</div>
        </div>
      )}
    </form>
  );
}
