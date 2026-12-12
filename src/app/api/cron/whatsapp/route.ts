import { db } from "@/lib/db";
import { notify } from "@/lib/notify";
import { prepareReminders } from "@/lib/whatsapp";

/**
 * Vercel Cron: her ayın 6'sında (5'i geçince borç gecikmiş sayılır) gecikmiş borçlu velilere
 * WhatsApp hatırlatmasını yalnızca HAZIRLAR. Hiçbir mesaj göndermez; yönetici /panel/whatsapp'ta onaylar.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    if (request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Yetkisiz", { status: 401 });
  } else if (!(request.headers.get("user-agent") ?? "").startsWith("vercel-cron")) {
    return new Response("Yetkisiz", { status: 401 });
  }
  const clubs = await db.club.findMany({ select: { id: true, slug: true } });
  const result: Record<string, number> = {};
  for (const c of clubs) {
    const n = await prepareReminders(c.id);
    result[c.slug] = n;
    if (n > 0) {
      await notify({
        clubId: c.id,
        kind: "WHATSAPP",
        title: `💬 ${n} veliye WhatsApp borç hatırlatması onayınızı bekliyor`,
        body: "Mesajlar siz onaylamadan gönderilmez.",
        link: "/panel/whatsapp",
      });
    }
  }
  return Response.json({ prepared: result });
}
