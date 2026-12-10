import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { money, fmtDate } from "@/components/format";
import { kdvOf, PRODUCT_CODES, splitVat } from "@/lib/luca/earsiv";
import { buyerOf, LUCA_TYPES, paidForMonth } from "@/lib/luca/invoices";

export const metadata: Metadata = { title: "Aylık Fatura" };

function months() {
  const out: { value: string; label: string }[] = [];
  const now = new Date(Date.now() + 3 * 3600_000);
  for (let i = 0; i < 12; i++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    out.push({ value: d.toISOString().slice(0, 7), label: d.toLocaleDateString("tr-TR", { month: "long", year: "numeric", timeZone: "UTC" }) });
  }
  return out;
}

export default async function InvoicesPage({ searchParams }: PageProps<"/panel/faturalar">) {
  const user = await requireUser(["ADMIN"]);
  const sp = await searchParams;
  const s = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const ms = months();
  const ym = /^\d{4}-\d{2}$/.test(s("ay")) ? s("ay") : ms[0].value;
  const types = sp.tip ? (Array.isArray(sp.tip) ? sp.tip : [sp.tip]).filter((t) => (LUCA_TYPES as readonly string[]).includes(t)) : [...LUCA_TYPES];
  const onlyNew = s("hepsi") !== "1";
  const list = await paidForMonth(user.clubId, ym, types, onlyNew);
  const sum = list.reduce((t, i) => { const v = splitVat(i.amount.toString(), kdvOf(i.type)); return { total: t.total + v.total, vat: t.vat + v.vat }; }, { total: 0, vat: 0 });
  const tl = (k: number) => money((k / 100).toFixed(2));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">🧾 Aylık Fatura (Luca e-Arşiv)</h1>
        <p className="text-slate-500">Seçilen ayda <b>ödenmiş</b> borçlar için Luca&apos;nın e-Arşiv Excel dosyası hazırlanır. Dosyayı TÜRMOB Luca e-Belge Portalı → Yükleme Araçları → <b>e-Arşiv Fatura</b> bölümüne yükleyin.</p>
      </div>

      <form className="card grid gap-4 sm:grid-cols-3">
        <div>
          <label className="label">Ay</label>
          <select name="ay" defaultValue={ym} className="input h-12">{ms.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}</select>
        </div>
        <div className="sm:col-span-2">
          <label className="label">Faturalanacak borç türleri (KDV)</label>
          <div className="flex flex-wrap gap-2">
            {LUCA_TYPES.map((t) => (
              <label key={t} className="flex cursor-pointer items-center gap-2 rounded-xl border-2 border-slate-200 px-3 py-2 text-sm font-semibold has-checked:border-brand-600 has-checked:bg-brand-50">
                <input type="checkbox" name="tip" value={t} defaultChecked={types.includes(t)} />{t} <span className="text-slate-500">%{kdvOf(t)}</span>
              </label>
            ))}
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="hepsi" value="1" defaultChecked={!onlyNew} /> Daha önce aktarılanları da göster</label>
        <button className="btn-secondary h-12">Listele</button>
      </form>

      {s("bos") === "1" && <p className="rounded-xl bg-amber-50 p-3 text-sm font-medium text-amber-900">Bu seçimde aktarılacak fatura yok.</p>}

      <section className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{list.length} fatura · toplam {tl(sum.total)} (KDV {tl(sum.vat)})</h2>
          {list.length > 0 && (
            <form method="post" action="/panel/faturalar/excel">
              <input type="hidden" name="ay" value={ym} />
              {types.map((t) => <input key={t} type="hidden" name="tip" value={t} />)}
              {onlyNew && <input type="hidden" name="yeni" value="1" />}
              <button className="h-12 rounded-xl bg-emerald-600 px-5 font-semibold text-white">⬇️ Luca Excel&apos;ini indir</button>
            </form>
          )}
        </div>
        {list.length > 0 && <p className="text-xs text-slate-500">İndirince bu faturalar &quot;Luca&apos;ya aktarıldı&quot; işaretlenir; bir dahaki listede çıkmaz. Fatura sporcu adına, sporcunun TC kimlik no&apos;suyla kesilir; TC&apos;si girilmemiş sporcuda 11111111111 yazılır.</p>}
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>Ödeme</th><th>Sporcu (alıcı)</th><th>TC</th><th>Kalem</th><th>Tutar</th><th>KDV</th><th>Luca</th></tr></thead>
            <tbody>
              {list.map((i) => {
                const v = splitVat(i.amount.toString(), kdvOf(i.type));
                const b = buyerOf(i);
                return (
                  <tr key={i.id}>
                    <td>{fmtDate(i.paidAt)}</td>
                    <td>{b.name}</td>
                    <td className={b.hasTc ? "text-slate-600" : "font-semibold text-amber-700"}>{b.hasTc ? "✓" : "TC yok"}</td>
                    <td><span className="text-xs text-slate-500">{PRODUCT_CODES[i.type]?.code ?? i.type}</span><br />{i.description ?? i.type}</td>
                    <td className="font-medium">{tl(v.total)}</td>
                    <td>{tl(v.vat)} <span className="text-xs text-slate-500">%{kdvOf(i.type)}</span></td>
                    <td className="text-xs">{i.lucaExportedAt ? `✓ ${i.lucaNo}` : "—"}</td>
                  </tr>
                );
              })}
              {list.length === 0 && <tr><td colSpan={7} className="py-6 text-center text-slate-500">Bu ay için ödenmiş ve aktarılmamış borç yok.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card space-y-2 text-sm text-slate-600">
        <h2 className="font-semibold text-slate-800">Luca&apos;da bir kez yapılacak ayar</h2>
        <p>Luca → Araçlar → <b>Ürün Bilgileri</b> bölümünde şu ürün kodları tanımlı olmalı:</p>
        <ul className="list-disc pl-5">{Object.values(PRODUCT_CODES).map((p) => <li key={p.code}><b>{p.code}</b> · {p.name}</li>)}</ul>
        <p>Yüklenen faturalar Luca&apos;da önce <b>Taslak e-Arşiv</b> olarak görünür; kontrol edip onaylayınca kesilir ve veliye gider.</p>
      </section>
    </div>
  );
}
