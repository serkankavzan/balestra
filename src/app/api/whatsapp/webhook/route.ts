import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { normalizePhone } from "@/lib/whatsapp";

/**
 * Meta WhatsApp webhook (Meta App › WhatsApp › Configuration › Callback URL:
 * https://portal.balestra.com.tr/api/whatsapp/webhook, Verify token = WHATSAPP_VERIFY_TOKEN).
 * - Mesaj durumları (iletildi / okundu / hata) kayda işlenir.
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
type Incoming = { from: string; type: string; text?: { body?: string }; button?: { text?: string } };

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
  let body: { entry?: { changes?: { value?: { statuses?: Status[]; messages?: Incoming[] } }[] }[] };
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
        const text = m.text?.body ?? m.button?.text ?? "";
        const optOut = STOP.test(text) ? true : START.test(text) ? false : null;
        if (optOut === null) continue;
        const from = normalizePhone(m.from);
        if (!from) continue;
        const users = await db.user.findMany({ where: { role: "PARENT", phone: { not: null } }, select: { id: true, phone: true } });
        const ids = users.filter((x) => normalizePhone(x.phone) === from).map((x) => x.id);
        if (ids.length) await db.user.updateMany({ where: { id: { in: ids } }, data: { whatsappOptOut: optOut } });
      }
    }
  }
  return new Response("ok");
}
