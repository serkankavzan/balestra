import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

/** Hoca profil fotoğrafı (kulübün giriş yapmış kullanıcılarına). ?v= sürümüyle önbelleğe alınır. */
export async function GET(_req: Request, ctx: RouteContext<"/api/hoca-foto/[id]">) {
  const user = await getCurrentUser();
  if (!user) return new Response("Giriş gerekli", { status: 401 });
  const { id } = await ctx.params;
  const img = await db.coachPhoto.findFirst({ where: { coachId: id, coach: { clubId: user.clubId } } });
  if (!img) return new Response("Bulunamadı", { status: 404 });
  return new Response(Buffer.from(img.data), {
    headers: { "Content-Type": img.mimeType, "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
