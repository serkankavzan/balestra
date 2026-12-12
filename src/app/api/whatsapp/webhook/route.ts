import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { normalizePhone, parentsByPhone } from "@/lib/whatsapp";

/**
 * Meta WhatsApp webhook (Meta App › WhatsApp › Configuration › Callback URL:
 * https://portal.balestra.com.tr/api/whatsapp/webhook, Verify token = WHATSAPP_VERIFY_TOKEN).
 * - Mesaj durumları (iletildi / okundu / hata) kayda işlenir.
 * - Veliden gelen her mesaj kaydedilir (panel › WhatsApp › Sohbetler).
 * - Veli "DUR" / "STOP" / "İPTAL" yazarsa artık mesaj gönderilmez; "BAŞLA" yazarsa tekrar açılır.
 */
export async function GET(request: Request) {
  const u = new URL(request.url);
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (token && u.searchParams.get("hub.mode") === "subscribe" && u.searchParams.get("hub.verify_token") === token) {
    return new Response(u.searchParams.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Yetkisiz", { status: 403 });
}

type Status = { id: string; status: string; errors?: { title?: string; message?: string; code?: number }[] };
type Media = { caption?: string; filename?: string };
type Incoming = {
  id: string; from: string; timestamp?: string; type: string;
  text?: { body?: string }; button?: { text?: string };
  interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } };
  image?: Media; video?: Media; document?: Media; audio?: Media; sticker?: Media;
  location?: { name?: string; address?: string; latitude?: number; longitude?: number };
  reaction?: { emoji?: string };
};
type Contact = { wa_id?: string; profile?: { name?: string } };

const MEDIA: Record<string, string> = { image: "📷 Fotoğraf", video: "🎥 Video", audio: "🎤 Sesli mesaj", document: "📄 Belge", sticker: "Çıkartma", contacts: "👤 Kişi kartı" };

function incomingText(m: Incoming) {
  if (m.text?.body) return m.text.body;
  if (m.button?.text) return m.button.text;
  const ir = m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title;
  if (ir) return ir;
  if (m.reaction) return `Tepki: ${m.reaction.emoji ?? ""}`;
  if (m.location) return `📍 Konum${m.location.name ? `: ${m.location.name}` : ""}${m.location.latitude ? ` (${m.location.latitude}, ${m.location.longitude})` : ""}`;
  const media = m.image ?? m.video ?? m.document ?? m.audio ?? m.sticker;
  const label = MEDIA[m.type] ?? `[${m.type}]`;
  return media?.caption ? `${label}: ${media.caption}` : media?.filename ? `${label}: ${media.filename}` : `${label} (içeriği panelde gösterilemiyor)`;
}

const STATUS: Record<string, string> = { delivered: "ILETILDI", read: "OKUNDU", failed: "HATA" };
const STOP = /^\s*(dur|stop|iptal|abonelikten\s*çık|istemiyorum)\s*[.!]*\s*$/i;
const START = /^\s*(başla|basla|start)\s*[.!]*\s*$/i;

export async function POST(request: Request) {
  const raw = await request.text();
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (secret) {
    const sig = request.headers.get("x-hub-signature-256") ?? "";
    const want = "sha256=" + createHmac("sha256", secret).update(raw).digest("hex");
    if (sig.length !== want.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return new Response("İmza geçersiz", { status: 401 });
  }
  let body: { entry?: { changes?: { value?: { statuses?: Status[]; messages?: Incoming[]; contacts?: Contact[] } }[] }[] };
  try { body = JSON.parse(raw); } catch { return new Response("ok"); }
  for (const e of body.entry ?? []) {
    for (const c of e.changes ?? []) {
      for (const s of c.value?.statuses ?? []) {
        const st = STATUS[s.status];
        if (!st) continue;
        const err = s.errors?.[0];
        // Okundu bilgisi iletildi'nin üzerine yazılır, tersi değil
        await db.whatsappMessage.updateMany({
          where: { wamid: s.id, ...(st === "ILETILDI" ? { status: { not: "OKUNDU" } } : {}) },
          data: { status: st, ...(err ? { error: `${err.code ?? ""} ${err.title ?? err.message ?? ""}`.trim().slice(0, 300) } : {}) },
        });
      }
      for (const m of c.value?.messages ?? []) {
        const from = normalizePhone(m.from);
        if (!from) continue;
        const text = incomingText(m);
        const club = await db.club.findFirst({ select: { id: true }, orderBy: { createdAt: "asc" } });
        if (!club) continue;
        const parents = await parentsByPhone(club.id, from);
        const contactName = c.value?.contacts?.find((x) => x.wa_id === m.from)?.profile?.name ?? c.value?.contacts?.[0]?.profile?.name ?? null;
        const at = m.timestamp ? new Date(Number(m.timestamp) * 1000) : new Date();
        // Meta aynı olayı birden çok gönderebilir: wamid tekil
        await db.whatsappMessage.upsert({
          where: { wamid: m.id },
          update: {},
          create: { clubId: club.id, userId: parents[0]?.id ?? null, direction: "IN", kind: "GELEN", status: "GELEN", to: from, contactName, text, wamid: m.id, createdAt: at },
        });
        const optOut = STOP.test(text) ? true : START.test(text) ? false : null;
        if (optOut !== null && parents.length) await db.user.updateMany({ where: { id: { in: parents.map((p) => p.id) } }, data: { whatsappOptOut: optOut } });
      }
    }
  }
  return new Response("ok");
}
