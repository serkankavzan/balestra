import "server-only";
import { db } from "@/lib/db";
import { isOverdue, toKurus } from "@/lib/billing";
import { memberBalances } from "@/lib/balance";

/**
 * Kulübün WhatsApp hattından velilere mesaj (Meta WhatsApp Business Cloud API).
 * Serkan'ın kuralı (2026-12-12): HİÇBİR mesaj kendiliğinden gitmez. Sistem yalnızca listeyi hazırlar
 * (WhatsappMessage, status BEKLIYOR); yönetici WhatsApp ekranında tek tek ya da toplu onaylayınca gider.
 *
 * Ortam değişkenleri (Vercel'e Serkan girer, sohbete yazılmaz):
 *   WHATSAPP_TOKEN            Meta sistem kullanıcısı kalıcı erişim anahtarı
 *   WHATSAPP_PHONE_NUMBER_ID  Balestra numarasının "Phone number ID"si
 *   WHATSAPP_VERIFY_TOKEN     Webhook doğrulama için kendi seçtiğimiz kelime
 *   WHATSAPP_APP_SECRET       (isteğe bağlı) webhook imzasını doğrulamak için uygulama gizli anahtarı
 *   WHATSAPP_WABA_ID          WhatsApp hesabı kimliği (şablonları Meta'ya göndermek için)
 *   WHATSAPP_API_VERSION      (isteğe bağlı) varsayılan v25.0
 */

/** Meta'da onaylatılacak şablonlar. Metin Meta'ya gönderilenle birebir aynı olmalı. */
export const TEMPLATES = {
  BORC: {
    name: process.env.WHATSAPP_TEMPLATE_BORC || "borc_hatirlatma",
    label: "Gecikmiş borç hatırlatması",
    category: "UTILITY",
    example: ["Ayşe", "Duru", "13.500,00 ₺"],
    body: "Merhaba {{1}}, {{2}} için Balestra Spor Kulübü'ne gecikmiş {{3}} ödemeniz bulunmaktadır. Aidatlar her ayın 5'ine kadar ödenir. Ödemenizi ve bakiyenizi veli portalından görebilirsiniz: portal.balestra.com.tr. Ödeme yaptıysanız bu mesajı dikkate almayınız.",
  },
  ODEME: {
    name: process.env.WHATSAPP_TEMPLATE_ODEME || "odeme_alindi",
    label: "Ödeme alındı bilgisi",
    category: "UTILITY",
    example: ["Ayşe", "Duru", "13.500,00 ₺", "0,00 ₺"],
    body: "Merhaba {{1}}, {{2}} için {{3}} tutarındaki ödemeniz alınmıştır. Güncel bakiyeniz: {{4}}. Teşekkür ederiz. Balestra Spor Kulübü",
  },
  DUYURU: {
    name: process.env.WHATSAPP_TEMPLATE_DUYURU || "kulup_duyuru",
    label: "Kulüp duyurusu (serbest metin)",
    category: "MARKETING",
    example: ["Ayşe", "Yeni yılınızı kutlar, sağlıklı ve başarılı bir yıl dileriz."],
    body: "Merhaba {{1}},\n\n{{2}}\n\nSevgilerimizle, Balestra Spor Kulübü",
  },
} as const;
export type WaKind = keyof typeof TEMPLATES;

export function waConfigured() {
  return !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

/** "0533 647 18 73", "+90 533…", "5336471873" → "905336471873". Geçersizse null. */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = "90" + d.slice(1);
  if (d.length === 10 && d.startsWith("5")) d = "90" + d;
  if (d.startsWith("90")) return d.length === 12 && d[2] === "5" ? d : null;
  return d.length >= 10 && d.length <= 15 ? d : null; // yurt dışı numara
}

const tl = (kurus: number) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(Math.abs(kurus) / 100);
export const balanceText = (k: number) => (k < 0 ? `${tl(k)} borç` : k > 0 ? `${tl(k)} alacak` : tl(0));
const fill = (body: string, params: string[]) => body.replace(/\{\{(\d)\}\}/g, (_, n) => params[Number(n) - 1] ?? "");
const names = (l: { firstName: string }[]) => l.map((m) => m.firstName).join(" ve ");

async function family(clubId: string, userId: string) {
  return db.member.findMany({
    where: { clubId, status: "ACTIVE", guardians: { some: { userId } } },
    select: { id: true, firstName: true, lastName: true },
    orderBy: { firstName: "asc" },
  });
}

/** Velinin (tüm çocukları için) gecikmiş borcu, kuruş. Fazla ödeme (alacak) düşülür. */
export async function parentOverdue(clubId: string, userId: string, today = new Date()) {
  const kids = await family(clubId, userId);
  if (!kids.length) return { kids, kurus: 0, balance: 0 };
  const ids = kids.map((k) => k.id);
  const open = await db.invoice.findMany({ where: { clubId, memberId: { in: ids }, status: "OPEN" }, select: { status: true, dueDate: true, amount: true, paidPart: true } });
  const overdue = open.filter((i) => isOverdue(i, today)).reduce((t, i) => t + toKurus(i.amount) - toKurus(i.paidPart), 0);
  const bal = [...(await memberBalances(clubId, ids)).values()];
  const credit = bal.reduce((t, b) => t + b.diff, 0);
  return { kids, kurus: Math.max(0, overdue - Math.max(0, credit)), balance: bal.reduce((t, b) => t + b.balance, 0) };
}

/** Gecikmiş borcu olan her veli için bekleyen hatırlatma hazırlar (gönderMEZ). Son 6 günde gönderilene/bekleyene tekrar eklemez. */
export async function prepareReminders(clubId: string) {
  const now = new Date();
  const since = new Date(now.getTime() - 6 * 86_400_000);
  const parents = await db.user.findMany({
    where: { clubId, role: "PARENT", whatsappOptOut: false, guardianOf: { some: { member: { status: "ACTIVE" } } } },
    select: { id: true },
  });
  const skip = new Set(
    (await db.whatsappMessage.findMany({
      where: { clubId, kind: "BORC", OR: [{ status: "BEKLIYOR" }, { sentAt: { gte: since } }] },
      select: { userId: true },
    })).map((m) => m.userId),
  );
  let added = 0;
  for (const p of parents) {
    if (skip.has(p.id)) continue;
    const { kurus } = await parentOverdue(clubId, p.id, now);
    if (kurus <= 0) continue;
    await db.whatsappMessage.create({ data: { clubId, userId: p.id, kind: "BORC" } });
    added++;
  }
  return added;
}

/** Tek veliye hatırlatma ekler (yönetici "listeye ekle" dediğinde). */
export async function queueReminderFor(clubId: string, userId: string) {
  const exists = await db.whatsappMessage.findFirst({ where: { clubId, userId, kind: "BORC", status: "BEKLIYOR" } });
  if (!exists) await db.whatsappMessage.create({ data: { clubId, userId, kind: "BORC" } });
}

/** Meta değişkenlerinde satır sonu/sekme ve 4'ten fazla boşluk yasak: tek satıra indirilir. */
export function cleanFreeText(t: string) {
  return t.replace(/[\r\n\t]+/g, " ").replace(/ {2,}/g, " ").trim().slice(0, 1000);
}

/** Serbest metin duyurusu kuyruğa (gönderMEZ). userIds tekrarsız olmalı. */
export async function queueAnnouncement(clubId: string, userIds: string[], text: string) {
  const t = cleanFreeText(text);
  if (!t || !userIds.length) return 0;
  const r = await db.whatsappMessage.createMany({ data: userIds.map((userId) => ({ clubId, userId, kind: "DUYURU", params: [t] })) });
  return r.count;
}

/** Ödeme onaylanınca/işlenince velilere "ödemeniz alındı" mesajı kuyruğa eklenir (gönderMEZ). Hata asıl işlemi bozmaz. */
export async function queuePaymentReceipt(clubId: string, paymentId: string) {
  try {
    const p = await db.payment.findFirst({
      where: { id: paymentId, clubId, status: "SUCCEEDED" },
      select: { amount: true, memberId: true, invoices: { select: { memberId: true } }, parts: { select: { invoice: { select: { memberId: true } } } } },
    });
    if (!p || toKurus(p.amount) <= 0) return;
    const memberIds = [...new Set([p.memberId, ...p.invoices.map((i) => i.memberId), ...p.parts.map((x) => x.invoice.memberId)].filter((x): x is string => !!x))];
    if (!memberIds.length) return;
    const members = await db.member.findMany({ where: { id: { in: memberIds } }, select: { firstName: true, guardians: { select: { userId: true } } } });
    const users = [...new Set(members.flatMap((m) => m.guardians.map((g) => g.userId)))];
    const amount = tl(toKurus(p.amount));
    for (const userId of users) {
      await db.whatsappMessage.create({ data: { clubId, userId, kind: "ODEME", paymentId, params: [names(members), amount] } });
    }
  } catch (err) {
    console.error("whatsapp kuyruğu yazılamadı", err);
  }
}

/** Bekleyen kaydın gönderilecek hali (güncel tutarlarla). Gönderilemeyecekse reason döner. */
type WaUser = { name: string; phone: string | null; whatsappOptOut: boolean };
export type Built =
  | { reason: string; user: WaUser | null; to: string | null }
  | { user: WaUser; to: string; kind: WaKind; params: string[]; text: string };

export async function buildMessage(m: { clubId: string; userId: string | null; kind: string; params: string[] }): Promise<Built> {
  const user = m.userId ? await db.user.findUnique({ where: { id: m.userId }, select: { name: true, phone: true, whatsappOptOut: true } }) : null;
  if (!user || !m.userId) return { reason: "Veli bulunamadı", user: null, to: null };
  const to = normalizePhone(user.phone);
  const base = { user, to };
  if (user.whatsappOptOut) return { ...base, reason: "Veli WhatsApp mesajı istemiyor (DUR)" };
  if (!to) return { ...base, reason: user.phone ? "Telefon numarası geçersiz" : "Velinin telefonu yok" };
  const first = user.name.split(" ")[0] || user.name;
  if (m.kind === "BORC") {
    const o = await parentOverdue(m.clubId, m.userId!);
    if (o.kurus <= 0) return { ...base, reason: "Gecikmiş borcu kalmadı" };
    const params = [first, names(o.kids), tl(o.kurus)];
    return { user, to, kind: "BORC", params, text: fill(TEMPLATES.BORC.body, params) };
  }
  if (m.kind === "ODEME") {
    const kids = await family(m.clubId, m.userId!);
    const bal = [...(await memberBalances(m.clubId, kids.map((k) => k.id))).values()].reduce((t, b) => t + b.balance, 0);
    const params = [first, m.params[0] ?? names(kids), m.params[1] ?? "", balanceText(bal)];
    return { user, to, kind: "ODEME", params, text: fill(TEMPLATES.ODEME.body, params) };
  }
  if (m.kind === "DUYURU") {
    const params = [first, m.params[0] ?? ""];
    if (!params[1]) return { ...base, reason: "Mesaj metni boş" };
    return { user, to, kind: "DUYURU", params, text: fill(TEMPLATES.DUYURU.body, params) };
  }
  return { ...base, reason: "Bilinmeyen mesaj türü" };
}

/** Meta Cloud API ile onaylı şablon mesajı gönderir. */
export async function sendTemplate(to: string, kind: WaKind, params: string[]): Promise<{ ok: true; wamid: string } | { ok: false; error: string }> {
  if (!waConfigured()) return { ok: false, error: "WhatsApp bağlantısı henüz kurulmadı" };
  const v = process.env.WHATSAPP_API_VERSION || "v25.0";
  try {
    const r = await fetch(`https://graph.facebook.com/${v}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to,
        type: "template",
        template: {
          name: TEMPLATES[kind].name,
          language: { code: "tr" },
          components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text })) }],
        },
      }),
    });
    const j = (await r.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string; code?: number } };
    if (!r.ok || !j.messages?.[0]?.id) return { ok: false, error: `Meta ${r.status}${j.error?.code ? ` (${j.error.code})` : ""}: ${(j.error?.message ?? "").slice(0, 200)}` };
    return { ok: true, wamid: j.messages[0].id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message.slice(0, 200) : "Bilinmeyen hata" };
  }
}

/** Yönetici onayıyla seçilen bekleyen mesajları gönderir. */
export async function sendQueued(clubId: string, ids: string[], sentById: string) {
  // Gönderilemeyenlerin kaydı tutulmaz (Serkan 2026-12-12): satır silinir, nedeni yalnız ekrandaki bildirimde görünür
  const skipped: string[] = [];
  const list = await db.whatsappMessage.findMany({ where: { clubId, id: { in: ids }, status: { in: ["BEKLIYOR", "HATA"] } }, orderBy: { createdAt: "asc" } });
  let sent = 0, failed = 0;
  for (const m of list) {
    // Aynı kaydın iki kez gitmesini önle (çift basma)
    const lock = await db.whatsappMessage.updateMany({ where: { id: m.id, status: m.status }, data: { status: "GONDERILIYOR" } });
    if (lock.count === 0) continue;
    const b = await buildMessage(m);
    if ("reason" in b) {
      await db.whatsappMessage.delete({ where: { id: m.id } });
      skipped.push(`${b.user?.name ?? "Veli"}: ${b.reason}`);
      continue;
    }
    const r = await sendTemplate(b.to, b.kind, b.params);
    await db.whatsappMessage.update({
      where: { id: m.id },
      data: r.ok
        ? { status: "GONDERILDI", wamid: r.wamid, to: b.to, text: b.text, sentAt: new Date(), sentById, error: null }
        : { status: "HATA", to: b.to, text: b.text, error: r.error, sentById },
    });
    if (r.ok) sent++; else failed++;
  }
  return { sent, failed, skipped };
}

const graph = (path: string) => `https://graph.facebook.com/${process.env.WHATSAPP_API_VERSION || "v25.0"}/${path}`;
const auth = () => ({ Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" });

/** Jetonun izinleri ve erişebildiği WhatsApp hesapları (Meta debug_token). Hata ayıklama için. */
export async function tokenInfo() {
  const t = process.env.WHATSAPP_TOKEN;
  if (!t) return null;
  try {
    const r = await fetch(graph(`debug_token?input_token=${encodeURIComponent(t)}`), { headers: auth(), cache: "no-store" });
    const j = (await r.json().catch(() => ({}))) as { data?: { is_valid?: boolean; app_id?: string; scopes?: string[]; granular_scopes?: { scope: string; target_ids?: string[] }[]; error?: { message?: string } } };
    const d = j.data;
    if (!d) return null;
    const waba = d.granular_scopes?.find((g) => g.scope === "whatsapp_business_management")?.target_ids ?? [];
    return { valid: !!d.is_valid, appId: d.app_id, scopes: d.scopes ?? [], waba };
  } catch {
    return null;
  }
}

/** Kullanılacak WhatsApp hesabı kimliği: jetonun yetkili olduğu tek hesap varsa o, yoksa WHATSAPP_WABA_ID. */
async function wabaId() {
  const env = process.env.WHATSAPP_WABA_ID?.trim();
  const info = await tokenInfo();
  if (info?.waba.length === 1 && info.waba[0] !== env) return info.waba[0];
  return env;
}

/** Meta'daki şablonların durumu (APPROVED / PENDING / REJECTED). */
export async function templateStatuses(): Promise<{ ok: true; list: Record<string, { status: string; reason?: string }> } | { ok: false; error: string }> {
  if (!process.env.WHATSAPP_TOKEN || !process.env.WHATSAPP_WABA_ID) return { ok: false, error: "WHATSAPP_TOKEN / WHATSAPP_WABA_ID girilmedi" };
  try {
    const id = await wabaId();
    const r = await fetch(graph(`${id}/message_templates?fields=name,status,language,rejected_reason&limit=100`), { headers: auth(), cache: "no-store" });
    const j = (await r.json().catch(() => ({}))) as { data?: { name: string; status: string; language: string; rejected_reason?: string }[]; error?: { message?: string } };
    if (!r.ok) {
      const info = await tokenInfo();
      const why = !info ? "Jeton okunamadı." : !info.valid ? "Jeton geçersiz." : `Jeton izinleri: ${info.scopes.filter((x) => x.startsWith("whatsapp")).join(", ") || "WhatsApp izni yok"}; yetkili WhatsApp hesapları: ${info.waba.join(", ") || "yok"}.`;
      return { ok: false, error: `Meta ${r.status}: ${(j.error?.message ?? "").slice(0, 120)} ${why}` };
    }
    const list: Record<string, { status: string; reason?: string }> = {};
    for (const t of j.data ?? []) if (t.language === "tr") list[t.name] = { status: t.status, reason: t.rejected_reason && t.rejected_reason !== "NONE" ? t.rejected_reason : undefined };
    return { ok: true, list };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message.slice(0, 200) : "Bilinmeyen hata" };
  }
}

/** Meta'da olmayan şablonları onaya gönderir. Metin TEMPLATES'teki ile birebir aynıdır. */
export async function submitTemplates() {
  const st = await templateStatuses();
  if (!st.ok) return { sent: [] as string[], errors: [st.error] };
  const sent: string[] = [];
  const errors: string[] = [];
  const id = await wabaId();
  for (const t of Object.values(TEMPLATES)) {
    if (st.list[t.name]) continue;
    const r = await fetch(graph(`${id}/message_templates`), {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({
        name: t.name,
        language: "tr",
        category: t.category,
        components: [{ type: "BODY", text: t.body, example: { body_text: [t.example] } }],
      }),
    });
    const j = (await r.json().catch(() => ({}))) as { error?: { message?: string; error_user_msg?: string } };
    if (r.ok) sent.push(t.name);
    else errors.push(`${t.name}: ${(j.error?.error_user_msg || j.error?.message || String(r.status)).slice(0, 200)}`);
  }
  return { sent, errors };
}

/** Numarası bu olan veliler (aynı numara birden çok veli kaydında olabilir). */
export async function parentsByPhone(clubId: string, phone: string) {
  const users = await db.user.findMany({ where: { clubId, role: "PARENT", phone: { not: null } }, select: { id: true, name: true, phone: true } });
  return users.filter((u) => normalizePhone(u.phone) === phone);
}

/** Veli son 24 saatte yazdıysa serbest metin gönderilebilir (WhatsApp kuralı); yoksa yalnız onaylı şablon. */
export async function windowOpen(clubId: string, phone: string) {
  const last = await db.whatsappMessage.findFirst({ where: { clubId, to: phone, direction: "IN" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
  return !!last && Date.now() - last.createdAt.getTime() < 24 * 3_600_000;
}

/** Serbest metin (yalnız 24 saat penceresi içinde). */
async function sendText(to: string, body: string): Promise<{ ok: true; wamid: string } | { ok: false; error: string }> {
  if (!waConfigured()) return { ok: false, error: "WhatsApp bağlantısı henüz kurulmadı" };
  try {
    const r = await fetch(graph(`${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`), {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to, type: "text", text: { preview_url: false, body } }),
    });
    const j = (await r.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string; code?: number } };
    if (!r.ok || !j.messages?.[0]?.id) return { ok: false, error: `Meta ${r.status}${j.error?.code ? ` (${j.error.code})` : ""}: ${(j.error?.message ?? "").slice(0, 200)}` };
    return { ok: true, wamid: j.messages[0].id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message.slice(0, 200) : "Bilinmeyen hata" };
  }
}

/**
 * Sohbetten yöneticinin yazdığı cevap (yöneticinin kendisi yazıp gönderdiği için onay odur).
 * 24 saat içinde serbest metin; dışında "kulup_duyuru" şablonuyla ("Merhaba X, … Sevgilerimizle") gider.
 */
export async function sendReply(clubId: string, phone: string, text: string, sentById: string) {
  const body = text.trim().slice(0, 4000);
  if (!body) return { ok: false as const, error: "Mesaj boş" };
  const parents = await parentsByPhone(clubId, phone);
  const userId = parents[0]?.id ?? null;
  if (parents.length && (await db.user.count({ where: { id: { in: parents.map((p) => p.id) }, whatsappOptOut: true } })) > 0)
    return { ok: false as const, error: "Veli WhatsApp mesajı istemiyor (DUR yazdı). Önce Toplu Gönderim sekmesinden tekrar açın." };
  const open = await windowOpen(clubId, phone);
  let r: { ok: true; wamid: string } | { ok: false; error: string };
  let sentText = body;
  let kind = "CEVAP";
  if (open) r = await sendText(phone, body);
  else {
    const lastIn = await db.whatsappMessage.findFirst({ where: { clubId, to: phone, direction: "IN", contactName: { not: null } }, orderBy: { createdAt: "desc" }, select: { contactName: true } });
    const first = (parents[0]?.name ?? lastIn?.contactName ?? "").split(" ")[0] || "Değerli Velimiz";
    const params = [first, cleanFreeText(body)];
    r = await sendTemplate(phone, "DUYURU", params);
    sentText = fill(TEMPLATES.DUYURU.body, params);
    kind = "DUYURU";
  }
  if (!r.ok) return { ok: false as const, error: r.error };
  await db.whatsappMessage.create({
    data: { clubId, userId, direction: "OUT", kind, status: "GONDERILDI", to: phone, text: sentText, wamid: r.wamid, sentAt: new Date(), sentById },
  });
  return { ok: true as const, template: !open };
}

/** Gelen mesajların webhook'a düşmesi için WhatsApp hesabını uygulamaya abone eder. */
export async function subscribeApp() {
  if (!process.env.WHATSAPP_TOKEN || !process.env.WHATSAPP_WABA_ID) return { ok: false as const, error: "WHATSAPP_TOKEN / WHATSAPP_WABA_ID girilmedi" };
  const r = await fetch(graph(`${await wabaId()}/subscribed_apps`), { method: "POST", headers: auth() });
  const j = (await r.json().catch(() => ({}))) as { success?: boolean; error?: { message?: string } };
  return r.ok && j.success ? { ok: true as const } : { ok: false as const, error: `Meta ${r.status}: ${(j.error?.message ?? "").slice(0, 200)}` };
}

export async function appSubscribed() {
  if (!process.env.WHATSAPP_TOKEN || !process.env.WHATSAPP_WABA_ID) return false;
  try {
    const r = await fetch(graph(`${await wabaId()}/subscribed_apps`), { headers: auth(), cache: "no-store" });
    const j = (await r.json().catch(() => ({}))) as { data?: unknown[] };
    return r.ok && (j.data?.length ?? 0) > 0;
  } catch {
    return false;
  }
}
