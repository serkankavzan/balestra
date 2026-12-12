import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { SubmitButton } from "@/components/submit-button";
import { appSubscribed, buildMessage, normalizePhone, templateStatuses, TEMPLATES, waConfigured } from "@/lib/whatsapp";
import { isOverdue, toKurus } from "@/lib/billing";
import { memberBalances } from "@/lib/balance";
import { addMemberReminderAction, announceAction, optInAction, prepareAction, submitTemplatesAction, subscribeAction } from "./actions";
import { QueueForm, type Row } from "./queue-form";

/**
 * Velilere WhatsApp mesajları (Serkan 2026-12-12). Sistem listeyi hazırlar, hiçbir mesaj yönetici onayı olmadan gitmez:
 * tek tek "Gönder" ya da seçip "Seçilenleri gönder", ikisi de onay sorusuyla.
 */
export async function ListTab() {
  const user = await requireUser(["ADMIN"]);
  const ready = waConfigured();
  const subscribed = await appSubscribed();
  const tpl = process.env.WHATSAPP_WABA_ID && process.env.WHATSAPP_TOKEN ? await templateStatuses() : null;
  const [queue, parents, optedOut] = await Promise.all([
    db.whatsappMessage.findMany({ where: { clubId: user.clubId, direction: "OUT", status: { in: ["BEKLIYOR", "HATA"] } }, orderBy: { createdAt: "asc" } }),
    db.user.findMany({
      where: { clubId: user.clubId, role: "PARENT", guardianOf: { some: { member: { status: "ACTIVE" } } } },
      select: { id: true, name: true, phone: true },
      orderBy: { name: "asc" },
    }),
    db.user.findMany({ where: { clubId: user.clubId, role: "PARENT", whatsappOptOut: true }, select: { id: true, name: true, phone: true } }),
  ]);
  // Sporcu seçicide borç sistemden gelir (elle yazılmaz)
  const [members, branches, groups, openInv] = await Promise.all([
    db.member.findMany({ where: { clubId: user.clubId, status: "ACTIVE" }, select: { id: true, firstName: true, lastName: true }, orderBy: [{ firstName: "asc" }, { lastName: "asc" }] }),
    db.branch.findMany({ where: { clubId: user.clubId }, orderBy: { name: "asc" } }),
    db.trainingGroup.findMany({ where: { clubId: user.clubId }, include: { branch: true }, orderBy: [{ branch: { name: "asc" } }, { name: "asc" }] }),
    db.invoice.findMany({ where: { clubId: user.clubId, status: "OPEN", member: { status: "ACTIVE" } }, select: { memberId: true, status: true, dueDate: true, amount: true, paidPart: true } }),
  ]);
  const now = new Date();
  const overdueBy = new Map<string, number>();
  for (const i of openInv) if (isOverdue(i, now)) overdueBy.set(i.memberId, (overdueBy.get(i.memberId) ?? 0) + toKurus(i.amount) - toKurus(i.paidPart));
  const bal = await memberBalances(user.clubId);
  const tl = (k: number) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(Math.abs(k) / 100);
  const debtLabel = (id: string) => {
    const o = overdueBy.get(id) ?? 0;
    const b = bal.get(id)?.balance ?? 0;
    return o > 0 ? `gecikmiş ${tl(o)}` : b < 0 ? `borç ${tl(b)} (gecikmemiş)` : b > 0 ? `alacak ${tl(b)}` : "borç yok";
  };
  const debtors = members.filter((m) => (overdueBy.get(m.id) ?? 0) > 0);
  const names = new Map(parents.map((p) => [p.id, p]));

  const rows: Row[] = [];
  for (const m of queue) {
    const b = await buildMessage(m);
    const p = m.userId ? names.get(m.userId) : undefined;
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
    <div className="space-y-5 bg-[#f0f2f5] p-4 sm:p-6">
      <p className="rounded-xl bg-[#d9fdd3] px-4 py-2 text-sm text-[#111b21]">🔒 Sistem mesajları sadece hazırlar. Siz onaylamadan hiçbir veliye mesaj gitmez.</p>

      {!ready && (
        <section className="rounded-2xl border-4 border-amber-400 bg-amber-50 p-4 text-amber-900">
          <p className="font-bold">WhatsApp bağlantısı henüz kurulmadı</p>
          <p className="text-sm">Meta&apos;daki kurulum bitip WHATSAPP_TOKEN ve WHATSAPP_PHONE_NUMBER_ID Vercel&apos;e girilince gönder butonları açılır. Listeyi şimdiden hazırlayıp kontrol edebilirsiniz.</p>
        </section>
      )}

      {tpl && (
        <section className="card space-y-2">
          <h2 className="text-lg font-bold">Meta mesaj şablonları</h2>
          {!tpl.ok ? <p className="text-sm text-red-700">Meta&apos;ya bağlanılamadı: {tpl.error}</p> : (
            <ul className="space-y-1 text-sm">
              {Object.values(TEMPLATES).map((t) => {
                const s = tpl.list[t.name];
                const label = !s ? "Gönderilmedi" : s.status === "APPROVED" ? "Onaylandı ✓" : s.status === "PENDING" ? "Onay bekliyor" : s.status === "REJECTED" ? "Reddedildi" : s.status;
                const cls = !s ? "bg-slate-200 text-slate-700" : s.status === "APPROVED" ? "bg-emerald-100 text-emerald-800" : s.status === "REJECTED" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-800";
                return (
                  <li key={t.name} className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${cls}`}>{label}</span>
                    <b>{t.label}</b> <span className="text-slate-500">({t.name})</span>
                    {s?.reason && <span className="text-xs text-red-700">{s.reason}</span>}
                  </li>
                );
              })}
            </ul>
          )}
          {tpl.ok && Object.values(TEMPLATES).some((t) => !tpl.list[t.name]) && (
            <form action={submitTemplatesAction}>
              <SubmitButton pendingText="Gönderiliyor…" className="h-12 rounded-xl bg-[#00a884] px-5 font-bold text-white">📨 Şablonları Meta&apos;ya onaya gönder</SubmitButton>
            </form>
          )}
        </section>
      )}

      {ready && !subscribed && (
        <section className="card space-y-2">
          <h2 className="text-lg font-bold">Gelen mesajlar kapalı</h2>
          <p className="text-sm text-slate-600">Velilerin yazdıkları Sohbetler&apos;e düşsün diye WhatsApp hesabını uygulamaya bağlayın (bir kez).</p>
          <form action={subscribeAction}>
            <SubmitButton pendingText="Açılıyor…" className="h-12 rounded-xl bg-[#00a884] px-5 font-bold text-white">📥 Gelen mesajları aç</SubmitButton>
          </form>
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
          <form action={addMemberReminderAction} className="flex flex-wrap gap-2">
            <select name="memberId" required defaultValue="" className="h-12 max-w-80 rounded-xl border border-slate-300 px-3 text-sm">
              <option value="" disabled>Tek sporcu seç (borcu otomatik gelir)…</option>
              {debtors.length > 0 && (
                <optgroup label="Gecikmiş borcu olanlar">
                  {debtors.map((m) => <option key={m.id} value={m.id}>{m.firstName} {m.lastName} · {debtLabel(m.id)}</option>)}
                </optgroup>
              )}
              <optgroup label="Tüm sporcular">
                {members.map((m) => <option key={m.id} value={m.id}>{m.firstName} {m.lastName} · {debtLabel(m.id)}</option>)}
              </optgroup>
            </select>
            <SubmitButton pendingText="…" className="h-12 rounded-xl bg-slate-700 px-4 font-semibold text-white">Hatırlatma ekle</SubmitButton>
          </form>
        </div>
      </section>

      <section className="card space-y-3">
        <h2 className="text-lg font-bold">✍️ Mesaj yaz</h2>
        <p className="text-sm text-slate-600">Yılbaşı kutlaması, duyuru vb. Mesaj &quot;Merhaba (veli adı),&quot; ile başlar, &quot;Sevgilerimizle, Balestra Spor Kulübü&quot; ile biter. Önce listeye eklenir, siz onaylayınca gider. Satır sonları tek satıra çevrilir.</p>
        <form action={announceAction} className="space-y-2">
          <textarea name="text" required maxLength={1000} rows={4} placeholder="Yeni yılınızı kutlar, sağlıklı ve başarılı bir yıl dileriz…"
            className="w-full rounded-xl border border-slate-300 p-3 text-sm" />
          <div className="flex flex-wrap gap-2">
            <select name="target" required defaultValue="" className="h-12 max-w-80 rounded-xl border border-slate-300 px-3 text-sm">
              <option value="" disabled>Kime gidecek?</option>
              <option value="all:">Tüm velilere</option>
              <optgroup label="Şube">
                {branches.map((b) => <option key={b.id} value={`branch:${b.id}`}>{b.name}</option>)}
              </optgroup>
              <optgroup label="Grup">
                {groups.map((g) => <option key={g.id} value={`group:${g.id}`}>{g.name}</option>)}
              </optgroup>
              <optgroup label="Tek sporcunun velisi">
                {members.map((m) => <option key={m.id} value={`member:${m.id}`}>{m.firstName} {m.lastName}</option>)}
              </optgroup>
            </select>
            <SubmitButton pendingText="Ekleniyor…" className="h-12 rounded-xl bg-brand-600 px-5 font-bold text-white">Listeye ekle</SubmitButton>
          </div>
        </form>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">2. Kontrol et ve onayla ({rows.length} bekliyor)</h2>
        {rows.length === 0 ? <p className="card text-sm text-slate-500">Onay bekleyen mesaj yok.</p> : <QueueForm rows={rows} ready={ready} />}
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
