import { db } from "@/lib/db";
import { getCurrentUser, STAFF_ROLES } from "@/lib/auth";

export async function GET(req: Request, ctx: RouteContext<"/api/belge/[id]">) {
  const user = await getCurrentUser();
  if (!user) return new Response("Giriş gerekli", { status: 401 });
  const { id } = await ctx.params;
  const staff = STAFF_ROLES.includes(user.role);
  const doc = await db.memberDocument.findFirst({
    where: staff
      ? { id, clubId: user.clubId }
      : { id, clubId: user.clubId, member: { status: "ACTIVE", guardians: { some: { userId: user.id } } } },
  });
  if (!doc) return new Response("Bulunamadı", { status: 404 });
  return new Response(Buffer.from(doc.data), {
    headers: {
      "Content-Type": doc.mimeType,
      "Content-Disposition": `${new URL(req.url).searchParams.get("indir") ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(doc.fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
