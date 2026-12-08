import { db } from "@/lib/db";
import { periodOf } from "@/lib/billing";
import { createMonthlyDues } from "@/lib/dues";

/**
 * Vercel Cron: her ayın 1–3'ünde sabah çalışır ve o ayın aidatlarını aktif tüm sporculara yazar.
 * Aynı ay için tekrar çalışması güvenlidir (zaten yazılmış aidat tekrar oluşmaz).
 */
export async function GET(request: Request) {
  // Türkiye saatine göre bugün
  const now = new Date(Date.now() + 3 * 60 * 60 * 1000);
  const secret = process.env.CRON_SECRET;
  if (secret) {
    if (request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Yetkisiz", { status: 401 });
  } else {
    // CRON_SECRET tanımlı değilse yalnızca Vercel Cron'dan ve ayın ilk 3 günü kabul edilir
    const fromVercel = (request.headers.get("user-agent") ?? "").startsWith("vercel-cron");
    if (!fromVercel || now.getUTCDate() > 3) return new Response("Yetkisiz", { status: 401 });
  }
  const period = periodOf(now);
  const clubs = await db.club.findMany({ select: { id: true, slug: true } });
  const result: Record<string, number> = {};
  for (const c of clubs) result[c.slug] = await createMonthlyDues(c.id, period);
  return Response.json({ period, created: result });
}
