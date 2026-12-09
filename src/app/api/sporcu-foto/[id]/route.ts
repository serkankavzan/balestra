import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

/** Sporcu fotoğrafı: kulüp personeli, antrenör ve sporcunun velisi görebilir. */
export async function GET(_req: Request, ctx: RouteContext<"/api/sporcu-foto/[id]">) {
  const user = await getCurrentUser();
  if (!user) return new Response("Giriş gerekli", { status: 401 });
  const { id } = await ctx.params;
  const img = await db.memberPhoto.findFirst({
    where: {
      memberId: id,
      member: { clubId: user.clubId, ...(user.role === "PARENT" ? { guardians: { some: { userId: user.id } } } : {}) },
    },
  });
  if (!img) return new Response("Bulunamadı", { status: 404 });
  return new Response(Buffer.from(img.data), {
    headers: { "Content-Type": img.mimeType, "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
