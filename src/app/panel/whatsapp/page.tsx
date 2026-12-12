import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { SubmitButton } from "@/components/submit-button";
import { Toast } from "@/components/toast";
import { buildMessage, normalizePhone, TEMPLATES, waConfigured } from "@/lib/whatsapp";
import { addParentAction, optInAction, prepareAction } from "./actions";
import { QueueForm, type Row } from "./queue-form";

export const metadata: Metadata = { title: "WhatsApp Mesajları" };
// Toplu gönderim birkaç dakika sürebilir
export const maxDuration = 300;

const STATUS: Record<string, { label: string; cls: string }> = {
  GONDERILDI: { label: "Gönderildi", cls: "bg-sky-100 text-sky-800" },
  ILETILDI: { label: "İletildi ✓✓", cls: "bg-emerald-100 text-emerald-800" },
  OKUNDU: { label: "Okundu ✓✓", cls: "bg-blue-600 text-white" },
  HATA: { label: "Hata", cls: "bg-red-100 text-red-800" },
  IPTAL: { label: "Gönderilmedi", cls: "bg-slate-200 text-slate-700" },
  GONDERILIYOR: { label: "Gönderiliyor", cls: "bg-amber-100 text-amber-800" },
};
const when = (d: Date) => d.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/**
 * Velilere WhatsApp mesajları (Serkan 2026-12-12). Sistem listeyi hazırlar, hiçbir mesaj yönetici onayı olmadan gitmez:
 * tek tek "Gönder" ya da seçip "Seçilenleri gönder", ikisi de onay sorusuyla.
 */
export default async function WhatsappPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser(["ADMIN"]);
  const sp = await searchParams;
  const msg = typeof sp.m === "string" ? sp.m : "";
  const ready = waConfigured();
  const [queue, history, parents, optedOut] = await Promise.all([
    db.whatsappMessage.findMany({ where: { clubId: user.clubId, status: { in: ["BEKLIYOR", "HATA"] } }, orderBy: { createdAt: "asc" } }),
    db.whatsappMessage.findMany({ where: { clubId: user.clubId, status: { notIn: ["BEKLIYOR", "HATA"] } }, orderBy: { createdAt: "desc" }, take: 100 }),
    db.user.findMany({
      where: { clubId: user.clubId, role: "PARENT", guardianOf: { some: { member: { status: "ACTIVE" } } } },
      select: { id: true, name: true, phone: true },
      orderBy: { name: "asc" },
    }),
    db.user.findMany({ where: { clubId: user.clubId, role: "PARENT", whatsappOptOut: true }, select: { id: true, name: true, phone: true } }),
  ]);
  const names = new Map(parents.map((p) => [p.id, p]));
  const histUsers = await db.user.findMany({ where: { id: { in: [...new Set(history.map((h) => h.userId))] } }, select: { id: true, name: true } });
  const histName = new Map(histUsers.map((u) => [u.id, u.name]));

  const rows: Row[] = [];
  for (const m of queue) {
    const b = await buildMessage(m);
    const p = names.get(m.userId);
    rows.push({
      id: m.id,
      parent: b.user?.name ?? p?.name ?? "?",
      phone: b.to ? `+${b.to}` : b.user?.phone ?? "telefon yok",
      kind: m.kind,
      text: "text" in b ? b.text : null,
      problem: "reason" in b ? b.reason : null,
      failed: m.status === "HATA" ? m.error : null,
    });
  }
  const noPhone = parents.filter((p) => !normalizePhone(p.phone));

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {msg && <Toast>{msg}</Toast>}
      <div>
        <h1 className="text-2xl font-bold">💬 WhatsApp Mesajları</h1>
        <p className="text-sm text-white/80">Sistem mesajları sadece hazırlar. Siz onaylamadan hiçbir veliye mesaj gitmez.</p>
      </div>

      {!ready && (
        <section className="rounded-2xl border-4 border-amber-400 bg-amber-50 p-4 text-amber-900">
          <p className="font-bold">WhatsApp bağlantısı henüz kurulmadı</p>
          <p className="text-sm">Meta&apos;daki kurulum bitip WHATSAPP_TOKEN ve WHATSAPP_PHONE_NUMBER_ID Vercel&apos;e girilince gönder butonları açılır. Listeyi şimdiden hazırlayıp kontrol edebilirsiniz.</p>
        </section>
      )}

      <section className="card space-y-3">
        <h2 className="text-lg font-bold">1. Listeyi hazırla</h2>
        <p className="text-sm text-slate-600">
          Ayın 5&apos;i geçince ödenmemiş borcu olan velileri listeye ekler (her ayın 6&apos;sında sabah kendiliğinden de hazırlanır, size bildirim gelir).
          Son 6 günde hatırlatma gönderilen veli tekrar eklenmez. Ödeme işlendiğinde &quot;ödemeniz alındı&quot; mesajı da buraya düşer.
        </p>
        <div className="flex flex-wrap gap-3">
          <form action={prepareAction}>
            <SubmitButton pendingText="Hazırlanıyor…" className="h-12 rounded-xl bg-brand-600 px-5 font-bold text-white">📋 Gecikmiş borçluları listeye ekle</SubmitButton>
          </form>
          <form action={addParentAction} className="flex flex-wrap gap-2">
            <select name="userId" required defaultValue="" className="h-12 max-w-64 rounded-xl border border-slate-300 px-3 text-sm">
              <option value="" disabled>Tek veli seç…</option>
              {parents.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <SubmitButton pendingText="…" className="h-12 rounded-xl bg-slate-700 px-4 font-semibold text-white">Hatırlatma ekle</SubmitButton>
          </form>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">2. Kontrol et ve onayla ({rows.length} bekliyor)</h2>
        {rows.length === 0 ? <p className="card text-sm text-slate-500">Onay bekleyen mesaj yok.</p> : <QueueForm rows={rows} ready={ready} />}
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold">Gönderilenler (son 100)</h2>
        {history.length === 0 ? <p className="card text-sm text-slate-500">Henüz mesaj gönderilmedi.</p> : (
          <ul className="divide-y divide-slate-100 rounded-2xl bg-white">
            {history.map((h) => (
              <li key={h.id} className="space-y-1 px-4 py-3 text-sm">
                <p className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS[h.status]?.cls ?? "bg-slate-100"}`}>{STATUS[h.status]?.label ?? h.status}</span>
                  <b>{histName.get(h.userId) ?? "?"}</b>
                  <span className="text-slate-500">{h.to ? `+${h.to}` : ""} · {TEMPLATES[h.kind as keyof typeof TEMPLATES]?.label ?? h.kind} · {when(h.sentAt ?? h.createdAt)}</span>
                </p>
                {h.text && <p className="text-slate-600">{h.text}</p>}
                {h.error && <p className="text-xs text-red-700">{h.error}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {(optedOut.length > 0 || noPhone.length > 0) && (
        <section className="card space-y-3 text-sm">
          {optedOut.length > 0 && (
            <div className="space-y-1">
              <h3 className="font-bold">Mesaj istemeyen veliler (WhatsApp&apos;tan &quot;DUR&quot; yazdı)</h3>
              {optedOut.map((u) => (
                <form key={u.id} action={optInAction.bind(null, u.id)} className="flex items-center gap-2">
                  <span className="flex-1">{u.name} {u.phone && <span className="text-slate-500">· {u.phone}</span>}</span>
                  <button className="rounded-lg bg-slate-100 px-3 py-1 font-semibold">Tekrar aç</button>
                </form>
              ))}
            </div>
          )}
          {noPhone.length > 0 && (
            <div>
              <h3 className="font-bold">Telefonu olmayan / hatalı veliler ({noPhone.length})</h3>
              <p className="text-slate-600">{noPhone.map((p) => p.name).join(", ")}</p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
