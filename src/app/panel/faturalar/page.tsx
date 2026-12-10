import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { money, fmtDate } from "@/components/format";
import { kdvOf, PRODUCT_CODES, splitVat } from "@/lib/luca/earsiv";
import { buyerOf, LUCA_TYPES, lucaList, type LucaView } from "@/lib/luca/invoices";
import { RefreshForm } from "./refresh-form";

export const metadata: Metadata = { title: "Fatura Kes" };

function months() {
  const out: { value: string; label: string }[] = [];
  const now = new Date(Date.now() + 3 * 3600_000);
  for (let i = 0; i < 12; i++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    out.push({ value: d.toISOString().slice(0, 7), label: d.toLocaleDateString("tr-TR", { month: "long", year: "numeric", timeZone: "UTC" }) });
  }
  return out;
}

const CHOICES = [
  { v: "x", label: "✓ Fatura kes", on: "has-checked:bg-emerald-600 has-checked:text-white has-checked:ring-emerald-600" },
  { v: "later", label: "Sonra kesilecek", on: "has-checked:bg-amber-400 has-checked:text-slate-900 has-checked:ring-amber-400" },
  { v: "skip", label: "Kesilmeyecek", on: "has-checked:bg-slate-600 has-checked:text-white has-checked:ring-slate-600" },
] as const;

const TABS: { key: LucaView; label: string }[] = [
  { key: "bekleyen", label: "Kesilecekler" },
  { key: "kesilmeyecek", label: "Kesilmeyecek" },
  { key: "aktarilan", label: "Excel'e aktarılanlar" },
];

export default async function InvoicesPage({ searchParams }: PageProps<"/panel/faturalar">) {
  const user = await requireUser(["ADMIN"]);
  const sp = await searchParams;
  const s = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const ms = months();
  const ym = /^\d{4}-\d{2}$/.test(s("ay")) ? s("ay") : ms[0].value;
  const view: LucaView = (TABS.find((t) => t.key === s("g"))?.key) ?? "bekleyen";
  const tur = (LUCA_TYPES as readonly string[]).includes(s("tur")) ? s("tur") : "";
  const all = await lucaList(user.clubId, ym, view);
  const list = tur ? all.filter((i) => i.type === tur) : all;
  const counts = new Map<string, number>();
  for (const i of all) counts.set(i.type, (counts.get(i.type) ?? 0) + 1);
  const tl = (k: number) => money((k / 100).toFixed(2));
  const q = (extra: Record<string, string>) => `/panel/faturalar?${new URLSearchParams({ ay: ym, g: view, ...(tur ? { tur } : {}), ...extra })}`;
  const editable = view !== "aktarilan";
  const defaultChoice = (i: (typeof list)[number]) =>
    i.lucaStatus === "SKIP" ? "skip" : i.lucaStatus === "LATER" ? "later" : i.type === "AİDAT" ? "x" : "later";

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">🧾 Fatura Kes (Luca e-Arşiv)</h1>
        <p className="text-slate-500">Borç yazılan herkes burada listelenir (ödenmiş olsun olmasın). Her satırda seçin: <b>Fatura kes</b> olanlar Luca Excel&apos;ine girer; diğerleri &quot;sonra kesilecek&quot; ya da &quot;kesilmeyecek&quot; diye işaretlenir. Excel&apos;i Luca → Yükleme Araçları → <b>e-Arşiv Fatura</b> bölümüne yükleyin.</p>
      </div>

      <div className="card flex flex-wrap items-end gap-3">
        <form className="flex items-end gap-2">
          <input type="hidden" name="g" value={view} />
          <div>
            <label className="label">Borcun yazıldığı ay</label>
            <select name="ay" defaultValue={ym} className="input h-11">{ms.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}</select>
          </div>
          <button className="btn-secondary h-11">Göster</button>
        </form>
        <div className="ml-auto flex rounded-full bg-slate-100 p-1">
          {TABS.map((t) => (
            <Link key={t.key} href={q({ g: t.key })} className={`rounded-full px-4 py-2 text-sm font-semibold ${view === t.key ? "bg-white text-brand-700 shadow-sm" : "text-slate-600"}`}>{t.label}</Link>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {[["", `Tümü (${all.length})`], ...LUCA_TYPES.map((t) => [t, `${t} (${counts.get(t) ?? 0})`])].map(([k, l]) => (
          <Link key={k} href={q({ tur: k })} className={`rounded-full px-4 py-2 text-sm font-semibold ring-1 ${tur === k ? "bg-brand-600 text-white ring-brand-600" : "bg-white text-slate-700 ring-slate-300"}`}>{l}</Link>
        ))}
      </div>

      {s("kaydedildi") === "1" && <p className="rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800">✓ İşaretler kaydedildi. Excel&apos;e aktarılacak (Fatura kes) satır seçilmemişti.</p>}

      <RefreshForm className="card space-y-3">
        <input type="hidden" name="ay" value={ym} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">
            {list.length} kalem
            {view === "bekleyen" && <span className="ml-2 text-sm font-normal text-slate-500">(bu ay yazılan borçlar + önceki aylardan &quot;sonra kesilecek&quot; bırakılanlar)</span>}
          </h2>
          {editable && list.length > 0 && (
            <button className="h-12 rounded-xl bg-emerald-600 px-5 font-semibold text-white">📤 Kaydet ve Gönder</button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>Borç</th><th>Sporcu (alıcı)</th><th>TC</th><th>Kalem</th><th>Tutar</th><th>KDV</th><th>{editable ? "İşlem" : "Luca"}</th></tr></thead>
            <tbody>
              {list.map((i) => {
                const v = splitVat(i.amount.toString(), kdvOf(i.type));
                const b = buyerOf(i);
                const def = defaultChoice(i);
                return (
                  <tr key={i.id}>
                    <td>{fmtDate(i.createdAt)}<span className={`mt-0.5 block w-fit rounded-full px-2 text-[11px] font-semibold ${i.status === "PAID" ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-700"}`}>{i.status === "PAID" ? "Ödendi" : "Ödenmedi"}</span></td>
                    <td>{b.name}</td>
                    <td className={b.hasTc ? "text-slate-600" : "font-semibold text-amber-700"}>{b.hasTc ? "✓" : <Link href={`/panel/uyeler/${i.memberId}#bilgiler`}>TC yok ›</Link>}</td>
                    <td><span className="text-xs text-slate-500">{PRODUCT_CODES[i.type]?.code ?? i.type}</span><br />{i.description ?? i.type}</td>
                    <td className="font-medium">{tl(v.total)}</td>
                    <td>{tl(v.vat)} <span className="text-xs text-slate-500">%{kdvOf(i.type)}</span></td>
                    <td>
                      {editable ? (
                        <div className="flex gap-1">
                          {CHOICES.map((c) => (
                            <label key={c.v} className={`cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 ring-1 ring-slate-300 ${c.on}`}>
                              <input type="radio" name={`s_${i.id}`} value={c.v} defaultChecked={def === c.v} className="sr-only" />{c.label}
                            </label>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs">✓ {i.lucaNo} · {fmtDate(i.lucaExportedAt)}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {list.length === 0 && <tr><td colSpan={7} className="py-6 text-center text-slate-500">Bu listede kalem yok.</td></tr>}
            </tbody>
          </table>
        </div>
        {editable && list.length > 0 && <p className="text-xs text-slate-500">Aidatlar &quot;Fatura kes&quot; seçili gelir, diğerleri &quot;Sonra kesilecek&quot;. Sonra kesilecekler sonraki aylarda da bu listede kalır. Fatura tarihi, dosyayı indirdiğiniz gündür. Fatura sporcu adına ve TC&apos;siyle kesilir; TC&apos;si girilmemişse 11111111111 yazılır.</p>}
      </RefreshForm>

      <section className="card space-y-2 text-sm text-slate-600">
        <h2 className="font-semibold text-slate-800">Luca&apos;da bir kez yapılacak ayar</h2>
        <p>Luca → Araçlar → <b>Ürün Bilgileri</b> bölümünde şu ürün kodları tanımlı olmalı:</p>
        <ul className="list-disc pl-5">{Object.values(PRODUCT_CODES).map((p) => <li key={p.code}><b>{p.code}</b> · {p.name} · KDV %{p.kdv}</li>)}</ul>
        <p>Yüklenen faturalar Luca&apos;da önce <b>Taslak e-Arşiv</b> olarak görünür; kontrol edip onaylayınca kesilir.</p>
      </section>
    </div>
  );
}
