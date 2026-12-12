import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { money, fmtDate } from "@/components/format";
import { kdvOf, PRODUCT_CODES, splitVat } from "@/lib/luca/earsiv";
import { buyerOf, LUCA_TYPES, lucaCounts, lucaList, type LucaView } from "@/lib/luca/invoices";
import { confirmLucaBatch, hideLuca, unhideLuca, markAllLuca, markLuca, reCutLuca, setLucaNextNo, undoLuca, undoLucaBatch } from "./actions";
import { ConfirmButton } from "./confirm-button";
import { lucaNextSeq, lucaNo, lucaYear } from "@/lib/luca/seq";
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

/** Bölümler (Serkan 2026-12-10): kesilecek yeşil, bekleyen sarı, kesilmeyecek kırmızı. */
const TABS: { key: LucaView; label: string; dot: string; on: string }[] = [
  { key: "bekleyen", label: "Bekleyen", dot: "bg-amber-400", on: "bg-amber-100 text-amber-900 ring-amber-400" },
  { key: "kesilecek", label: "Kesilecek", dot: "bg-emerald-500", on: "bg-emerald-100 text-emerald-900 ring-emerald-500" },
  { key: "kesilmeyecek", label: "Kesilmeyecek", dot: "bg-rose-500", on: "bg-rose-100 text-rose-900 ring-rose-500" },
  { key: "aktarilan", label: "Faturası kesilenler", dot: "bg-slate-400", on: "bg-slate-200 text-slate-900 ring-slate-400" },
];

const MOVES: { to: Exclude<LucaView, "aktarilan">; icon: string; title: string; cls: string }[] = [
  { to: "kesilecek", icon: "✓", title: "Kesilecek", cls: "bg-emerald-500 hover:bg-emerald-600" },
  { to: "bekleyen", icon: "⏳", title: "Bekleyen (sonra karar)", cls: "bg-amber-400 hover:bg-amber-500" },
  { to: "kesilmeyecek", icon: "✕", title: "Kesilmeyecek", cls: "bg-rose-500 hover:bg-rose-600" },
];

export default async function InvoicesPage({ searchParams }: PageProps<"/panel/faturalar">) {
  const user = await requireUser(["ADMIN"]);
  const sp = await searchParams;
  const s = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const ms = months();
  const ym = /^\d{4}-\d{2}$/.test(s("ay")) ? s("ay") : "";
  const view: LucaView = TABS.find((t) => t.key === s("g"))?.key ?? (s("g") === "gizli" ? "gizli" : "bekleyen");
  const tur = (LUCA_TYPES as readonly string[]).includes(s("tur")) ? s("tur") : "";
  const q = s("q").trim();
  const f = { type: tur || undefined, q, ym: ym || undefined };
  const [list, counts, typeCounts, seq] = await Promise.all([
    lucaList(user.clubId, view, f),
    lucaCounts(user.clubId, f),
    Promise.all(LUCA_TYPES.map(async (t) => (await lucaCounts(user.clubId, { ...f, type: t }))[view])),
    lucaNextSeq(user.clubId),
  ]);
  const year = lucaYear();
  const allOfView = typeCounts.reduce((a, b) => a + b, 0);
  const tl = (k: number) => money((k / 100).toFixed(2));
  const href = (extra: Record<string, string>) => {
    const p = { g: view, ...(tur ? { tur } : {}), ...(q ? { q } : {}), ...(ym ? { ay: ym } : {}), ...extra };
    return `/panel/faturalar?${new URLSearchParams(Object.entries(p).filter(([, v]) => v))}`;
  };
  const tab = TABS.find((t) => t.key === view) ?? { key: "gizli", label: "Silinenler (faturası hiç kesilmeyecek)", dot: "bg-slate-500", on: "" };
  const total = list.reduce((a, i) => a + splitVat(i.amount.toString(), kdvOf(i.type)).total, 0);
  const reCut = view === "aktarilan" && s("tekrar") ? list.find((i) => i.id === s("tekrar")) : undefined;
  const prevCut = list.filter((i) => i.lucaPrevNo);
  const batchMap = new Map<string, { at: string; count: number; total: number; first: string; last: string; ok: number }>();
  if (view === "aktarilan") {
    for (const i of list) {
      if (!i.lucaExportedAt || !i.lucaNo) continue;
      const at = i.lucaExportedAt.toISOString();
      const b = batchMap.get(at) ?? { at, count: 0, total: 0, first: i.lucaNo, last: i.lucaNo, ok: 0 };
      b.count++; if (i.lucaConfirmedAt) b.ok++; b.total += splitVat(i.amount.toString(), kdvOf(i.type)).total;
      if (i.lucaNo < b.first) b.first = i.lucaNo;
      if (i.lucaNo > b.last) b.last = i.lucaNo;
      batchMap.set(at, b);
    }
  }
  const batches = [...batchMap.values()].sort((a, b) => b.at.localeCompare(a.at));
  const hidden = (
    <>
      <input type="hidden" name="from" value={view} />
      <input type="hidden" name="tur" value={tur} />
      <input type="hidden" name="q" value={q} />
      <input type="hidden" name="ay" value={ym} />
    </>
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">🧾 Fatura Kes (Luca e-Arşiv)</h1>
        <p className="text-slate-500">Yöneticinin panelden yazdığı her borç doğrudan <b>🟢 Kesilecek</b> bölümüne düşer; veli siparişleri ve otomatik aidatlar <b>🟡 Bekleyen</b>e gelir. İstemediğinizi <b>🔴 Kesilmeyecek</b> ya da <b>🟡 Bekleyen</b>e alabilirsiniz. Kesilecekler bölümünden <b>Kaydet ve Gönder</b> ile Luca Excel&apos;i iner; Luca → Yükleme Araçları → <b>e-Arşiv Fatura</b> bölümüne yüklenir.</p>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {TABS.map((t) => (
          <Link key={t.key} href={href({ g: t.key })} className={`flex items-center gap-2 rounded-2xl px-4 py-3 font-semibold ring-2 ${view === t.key ? t.on : "bg-white text-slate-700 ring-transparent"}`}>
            <span className={`h-4 w-4 shrink-0 rounded-full ${t.dot}`} />
            <span className="leading-tight">{t.label}</span>
            <span className="ml-auto text-xl">{counts[t.key]}</span>
          </Link>
        ))}
      </div>

      <form className="card flex flex-wrap items-end gap-3">
        <input type="hidden" name="g" value={view} />
        {tur && <input type="hidden" name="tur" value={tur} />}
        <div className="min-w-56 flex-1">
          <label className="label">Sporcu adıyla ara</label>
          <input name="q" defaultValue={q} placeholder="Ad veya soyad" className="input h-11" />
        </div>
        <div>
          <label className="label">Borcun yazıldığı ay</label>
          <select name="ay" defaultValue={ym} className="input h-11">
            <option value="">Tüm aylar</option>
            {ms.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
        </div>
        <button className="btn-primary h-11">🔍 Süz</button>
        {(q || ym || tur) && <Link href={`/panel/faturalar?g=${view}`} className="btn-secondary h-11">Temizle</Link>}
      </form>

      <div className="flex flex-wrap gap-2">
        {[["", `Tümü (${allOfView})`], ...LUCA_TYPES.map((t, i) => [t, `${t} (${typeCounts[i]})`])].map(([k, l]) => (
          <Link key={k} href={href({ tur: k })} className={`rounded-full px-4 py-2 text-sm font-semibold ring-1 ${tur === k ? "bg-brand-600 text-white ring-brand-600" : "bg-white text-slate-700 ring-slate-300"}`}>{l}</Link>
        ))}
      </div>

      {s("kaydedildi") === "1" && <p className="rounded-xl bg-amber-50 p-3 text-sm font-medium text-amber-800">Kesilecek bölümünde gönderilecek kalem yoktu.</p>}
      {s("geri") && <p className="rounded-xl bg-emerald-50 p-3 font-semibold text-emerald-800">✓ {s("geri")} fatura Kesilecek&apos;e geri alındı. Numaraları boşa çıktı; sıradaki dosya {lucaNo(year, seq.next)} ile başlar.</p>}
      {s("numara") && <p className="rounded-xl bg-emerald-50 p-3 font-semibold text-emerald-800">✓ Sıradaki fatura {lucaNo(year, Number(s("numara")))} numarasıyla başlayacak.</p>}
      {s("hata") === "numara" && <p className="rounded-xl bg-rose-50 p-3 font-semibold text-rose-800">Numara, son gönderilen faturadan ({lucaNo(year, seq.lastNo)}) büyük olmalı. Daha küçük bir numaradan devam etmek için önce son Excel&apos;i &quot;Geri al&quot; ile geri alın.</p>}
      {s("hata") === "no" && <p className="rounded-xl bg-rose-50 p-3 font-semibold text-rose-800">Yazdığınız numara son Excel dosyasında yok. Luca&apos;nın kestiği son numarayı dosyadaki numaralardan biri olarak yazın.</p>}
      {s("hata") === "onayli" && <p className="rounded-xl bg-rose-50 p-3 font-semibold text-rose-800">Bu dosya ya da ondan sonra gönderilen bir dosya &quot;Onaylandı&quot; olarak işaretli; geri alınamaz. Tek bir faturayı geri almak için satırdaki &quot;Geri al / tekrar kes&quot;i kullanın.</p>}
      {s("hata") === "parti" && <p className="rounded-xl bg-rose-50 p-3 font-semibold text-rose-800">Yalnızca en son gönderilen Excel dosyası geri alınabilir.</p>}

      {(view === "kesilecek" || view === "aktarilan") && (
        <section className="card flex flex-wrap items-end gap-3 ring-2 ring-brand-200">
          <div className="min-w-60 flex-1">
            <p className="text-sm text-slate-500">Sıradaki fatura numarası</p>
            <p className="font-mono text-2xl font-bold text-slate-900">{lucaNo(year, seq.next)}</p>
            <p className="text-xs text-slate-500">{seq.manual ? <>Elle ayarlandı (otomatik olsaydı {lucaNo(year, seq.auto)}).</> : <>Otomatik: son gönderilen {seq.lastNo ? lucaNo(year, seq.lastNo) : "—"} numarasından boşluksuz devam eder.</>}</p>
          </div>
          <form action={setLucaNextNo} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="back" value={view} />
            <div>
              <label className="label">Aksilik olursa: bu numaradan devam et</label>
              <input name="no" inputMode="numeric" placeholder={String(seq.next)} className="input h-12 w-44 font-mono" />
            </div>
            <ConfirmButton name="mode" value="elle" confirm="Sıradaki fatura bu numarayla başlasın mı? Aradaki numaralar atlanır." className="h-12 rounded-xl bg-brand-600 px-4 font-semibold text-white">↪ Bu numaradan devam ettir</ConfirmButton>
            {seq.manual && <button name="mode" value="otomatik" className="btn-secondary h-12">Otomatiğe dön</button>}
          </form>
        </section>
      )}

      {reCut && (
        <div className="space-y-3 rounded-2xl bg-rose-50 p-4 ring-2 ring-rose-400">
          <p className="text-lg font-bold text-rose-800">↩ Faturası kesilmiş kalemi geri al</p>
          <p className="text-rose-900"><b>{buyerOf(reCut).name}</b> · {PRODUCT_CODES[reCut.type]?.name ?? reCut.type} · {tl(splitVat(reCut.amount.toString(), kdvOf(reCut.type)).total)}<br />
            Fatura no <b>{reCut.lucaNo}</b>, {fmtDate(reCut.lucaExportedAt)} tarihinde Excel&apos;e aktarıldı. Fatura Luca&apos;da gerçekten kesildiyse, tekrar kesmeden önce Luca&apos;daki faturayı iptal edin; yoksa <b>aynı borç için ikinci fatura</b> oluşur.</p>
          <div className="flex flex-wrap gap-2">
            <form action={async () => { "use server"; await undoLuca(reCut.id); }}>
              <button className="h-11 rounded-xl bg-amber-500 px-4 font-semibold text-white">⏳ Bekleyen&apos;e geri al (kesilmedi)</button>
            </form>
            <form action={async () => { "use server"; await reCutLuca(reCut.id); }}>
              <button className="h-11 rounded-xl bg-rose-600 px-4 font-semibold text-white">✓ Yeniden Kesilecek&apos;e al</button>
            </form>
            <Link href={href({ tekrar: "" })} className="btn-secondary h-11">Vazgeç</Link>
          </div>
        </div>
      )}

      <section className="card space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <span className={`h-4 w-4 rounded-full ${tab.dot}`} />{tab.label}: {list.length} kalem · {tl(total)}
          </h2>
          {view === "kesilecek" && list.length > 0 && (
            <RefreshForm className="ml-auto" warn={prevCut.length ? `Dikkat: ${prevCut.length} kalemin faturası daha önce kesilmişti (${prevCut.map((i) => buyerOf(i).name).join(", ")}). Yine de tekrar kesilsin mi?` : undefined}>
              {list.map((i) => <input key={i.id} type="hidden" name={`s_${i.id}`} value="x" />)}
              <button className="h-12 rounded-xl bg-emerald-600 px-5 font-semibold text-white">
                📤 Kaydet ve Gönder ({list.length > 25 ? `ilk 25 / ${list.length}` : list.length})
              </button>
              {list.length > 25 && <span className="block text-xs text-slate-500">Luca bir dosyada 25 fatura işliyor; kalanlar için tekrar basın.</span>}
            </RefreshForm>
          )}
        </div>

        {view === "aktarilan" && batches.length > 0 && (
          <div className="space-y-2 rounded-xl bg-slate-50 p-3">
            <p className="text-sm font-semibold text-slate-700">Gönderilen Excel dosyaları</p>
            {batches.map((b, idx) => (
              <div key={b.at} className={`space-y-2 rounded-lg p-2 text-sm ${b.ok === b.count ? "bg-emerald-50 ring-2 ring-emerald-500" : "bg-white ring-2 ring-amber-300"}`}>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-semibold">{fmtDate(new Date(b.at))} {new Date(b.at).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" })}</span>
                  <span className="text-slate-600">{b.count} fatura · {b.first}{b.count > 1 ? ` – ${b.last}` : ""} · {tl(b.total)}</span>
                  {b.ok === b.count
                    ? <span className="rounded-full bg-emerald-600 px-3 py-1 font-semibold text-white">✅ Onaylandı</span>
                    : <>
                        <span className="rounded-full bg-amber-400 px-3 py-1 font-semibold text-amber-950">🟡 Onay bekliyor</span>
                        <form action={confirmLucaBatch}><input type="hidden" name="at" value={b.at} /><ConfirmButton confirm="Bu dosyadaki faturaların hepsi Luca'da kesildi mi?" className="h-10 rounded-xl bg-emerald-600 px-4 font-semibold text-white">✓ Onayla (Luca kesti)</ConfirmButton></form>
                      </>}
                  <a href={`/panel/faturalar/excel?parti=${encodeURIComponent(b.at)}`} className="ml-auto rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white">📥 Excel&apos;i tekrar indir</a>
                </div>
                {b.ok < b.count && !q && !tur && !ym && (
                  <form action={undoLucaBatch} className="flex flex-wrap items-end gap-2 rounded-lg bg-amber-50 p-2">
                    <input type="hidden" name="at" value={b.at} />
                    <span className="w-full text-xs font-semibold text-amber-900">Luca bu dosyayı kabul etmediyse ya da bir kısmını kestiyse:{idx > 0 && " (sıra bozulmasın diye bundan sonra gönderilen dosyalar da geri alınır)"}</span>
                    <ConfirmButton name="mode" value="tumu" confirm={`Bu dosyadaki ${b.count} fatura${idx > 0 ? ` ve bundan SONRA gönderilen ${idx} dosyanın faturaları` : ""} Kesilecek'e geri alınsın mı? Numaraları boşa çıkar, sıradaki dosya ${b.first} ile başlar.`} className="h-11 rounded-xl bg-rose-600 px-4 font-semibold text-white">↩ Luca kabul etmedi, hepsini geri al</ConfirmButton>
                    {b.count > 1 && (
                      <>
                        <div>
                          <label className="label">Luca&apos;nın kestiği son numara</label>
                          <input name="keepUpTo" inputMode="numeric" placeholder={b.first.slice(-4)} className="input h-11 w-40 font-mono" />
                        </div>
                        <ConfirmButton name="mode" value="kismi" confirm={`Yazdığınız numaradan sonraki faturalar${idx > 0 ? " (sonraki dosyalar dahil)" : ""} Kesilecek'e geri alınacak. Onaylıyor musunuz?`} className="h-11 rounded-xl bg-amber-500 px-4 font-semibold text-white">✂ Bu numaraya kadar kesildi, kalanları geri al</ConfirmButton>
                      </>
                    )}
                  </form>
                )}
              </div>
            ))}
          </div>
        )}

        {view === "kesilmeyecek" && (
          <p className="text-sm text-slate-600">🗑 <b>Sil</b>: kalem bu ekrandan kalkar ve faturası hiç kesilmez. Borç, ödeme ve bakiye değişmez. <Link href="/panel/faturalar?g=gizli" className="font-semibold text-brand-700">Silinenler ({counts.gizli}) ›</Link></p>
        )}
        {view === "gizli" && (
          <p className="text-sm text-slate-600">Buradakiler Fatura Kes ekranından silindi; borçları yerinde duruyor. <b>↩ Geri getir</b> kalemi Kesilmeyecek&apos;e geri alır. <Link href="/panel/faturalar?g=kesilmeyecek" className="font-semibold text-brand-700">‹ Kesilmeyecek</Link></p>
        )}
        {view !== "aktarilan" && view !== "gizli" && list.length > 1 && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-2 text-sm">
            <span className="text-slate-600">Listedeki {list.length} kalemin hepsini:</span>
            {MOVES.filter((m) => m.to !== view).map((m) => (
              <form key={m.to} action={markAllLuca}>
                {hidden}
                <input type="hidden" name="to" value={m.to} />
                <button className={`rounded-lg px-3 py-1.5 font-semibold text-white ${m.cls}`}>{m.icon} {m.title}</button>
              </form>
            ))}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>Durum</th><th>Borç</th><th>Sporcu (alıcı)</th><th>TC</th><th>Kalem</th><th>Tutar (KDV dahil)</th><th>KDV tutarı</th><th>KDV oranı</th></tr></thead>
            <tbody>
              {list.map((i) => {
                const v = splitVat(i.amount.toString(), kdvOf(i.type));
                const b = buyerOf(i);
                return (
                  <tr key={i.id}>
                    <td>
                      {view === "aktarilan" ? (
                        <div className="space-y-1">
                          {i.lucaConfirmedAt
                            ? <span className="block w-fit rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-bold text-white">✅ Luca onaylandı</span>
                            : <span className="block w-fit rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-bold text-amber-950">🟡 Excel&apos;e aktarıldı · onay bekliyor</span>}
                          <span className="block text-xs text-slate-500">{i.lucaNo} · {fmtDate(i.lucaExportedAt)}</span>
                          <Link href={href({ tekrar: i.id })} className="block text-xs font-semibold text-rose-700">↩ Geri al / tekrar kes…</Link>
                        </div>
                      ) : view === "gizli" ? (
                        <form action={unhideLuca.bind(null, i.id)}>
                          <button className="rounded-lg bg-slate-600 px-3 py-1.5 text-xs font-semibold text-white">↩ Geri getir</button>
                        </form>
                      ) : (
                        <div className="flex gap-1.5">
                          {view === "kesilmeyecek" && (
                            <form action={hideLuca.bind(null, i.id)}>
                              <ConfirmButton confirm={`${b.name} · ${i.description ?? i.type} Fatura Kes ekranından silinsin mi? Faturası hiç kesilmeyecek; borç ve bakiye değişmez.`} className="grid h-9 w-9 place-items-center rounded-full bg-slate-700 text-sm text-white" aria-label="Sil" title="Sil (faturası hiç kesilmeyecek)">🗑</ConfirmButton>
                            </form>
                          )}
                          {MOVES.map((m) => (
                            <form key={m.to} action={markLuca.bind(null, i.id, m.to)}>
                              <button title={m.title} aria-label={m.title} disabled={m.to === view}
                                className={`grid h-9 w-9 place-items-center rounded-full text-sm font-bold text-white ${m.to === view ? `${m.cls} ring-2 ring-offset-2 ring-slate-700` : `${m.cls} opacity-30 hover:opacity-100`}`}>{m.icon}</button>
                            </form>
                          ))}
                        </div>
                      )}
                    </td>
                    <td>{fmtDate(i.createdAt)}<span className={`mt-0.5 block w-fit rounded-full px-2 text-[11px] font-semibold ${i.status === "PAID" ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-700"}`}>{i.status === "PAID" ? "Ödendi" : "Ödenmedi"}</span></td>
                    <td>{b.name}{i.lucaPrevNo && view !== "aktarilan" && <span className="mt-0.5 block w-fit rounded-full bg-rose-100 px-2 text-[11px] font-semibold text-rose-700">⚠ Daha önce kesildi: {i.lucaPrevNo}</span>}</td>
                    <td className={b.hasTc ? "text-slate-600" : "font-semibold text-amber-700"}>{b.hasTc ? "✓" : <Link href={`/panel/uyeler/${i.memberId}#bilgiler`}>{b.badTc ? "TC geçersiz ›" : "TC yok ›"}</Link>}</td>
                    <td><span className="text-xs text-slate-500">{PRODUCT_CODES[i.type]?.code ?? i.type}</span><br />{i.description ?? i.type}</td>
                    <td className="font-medium">{tl(v.total)}</td>
                    <td>{tl(v.vat)}</td>
                    <td><span className="rounded-full bg-slate-100 px-2.5 py-1 text-sm font-semibold">%{kdvOf(i.type)}</span></td>
                  </tr>
                );
              })}
              {list.length === 0 && <tr><td colSpan={8} className="py-6 text-center text-slate-500">Bu bölümde kalem yok.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate-500"><Link href="/panel/uyeler/tc-yukle" className="font-semibold text-brand-700">🪪 TC&apos;leri toplu yükle ›</Link> Faturası kesilen kalem bir daha Bekleyen/Kesilecek listelerine gelmez; tekrar kesmek için Faturası kesilenler bölümünde uyarıyı onaylamak gerekir. Satırdaki yuvarlak düğmeler: 🟢 ✓ kesilecek · 🟡 ⏳ bekleyen · 🔴 ✕ kesilmeyecek. Fatura tarihi, Excel&apos;i indirdiğiniz gündür. Fatura sporcu adına ve TC&apos;siyle kesilir; TC girilmemişse 11111111111 yazılır.</p>
      </section>

      <section className="card space-y-2 text-sm text-slate-600">
        <h2 className="font-semibold text-slate-800">Luca&apos;da bir kez yapılacak ayar</h2>
        <p>Luca → Araçlar → <b>Ürün Bilgileri</b> bölümünde şu ürün kodları tanımlı olmalı:</p>
        <ul className="list-disc pl-5">{Object.values(PRODUCT_CODES).filter((p, i, a) => a.findIndex((x) => x.code === p.code) === i).map((p) => <li key={p.code}><b>{p.code}</b> · {p.name} · KDV %{p.kdv}</li>)}</ul>
        <p>Yüklenen faturalar Luca&apos;da önce <b>Taslak e-Arşiv</b> olarak görünür; kontrol edip onaylayınca kesilir.</p>
      </section>
    </div>
  );
}
