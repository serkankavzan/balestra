import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

/** Market ürün görseli (kulüp üyelerine). ?v= sürümüyle uzun süre önbelleğe alınır. */
export async function GET(_req: Request, ctx: RouteContext<"/api/urun/[id]">) {
  const user = await getCurrentUser();
  if (!user) return new Response("Giriş gerekli", { status: 401 });
  const { id } = await ctx.params;
  const img = await db.chargeItemImage.findFirst({ where: { itemId: id, item: { clubId: user.clubId } } });
  if (!img) return new Response("Bulunamadı", { status: 404 });
  return new Response(Buffer.from(img.data), {
    headers: { "Content-Type": img.mimeType, "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
