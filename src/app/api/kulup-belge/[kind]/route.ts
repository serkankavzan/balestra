import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { readFile } from "node:fs/promises";
import path from "node:path";

/** Yönetici kendi dosyasını yüklemediyse kullanılan hazır form (Serkan 2026-12-11: EK-3/D Veli İzni Belgesi). */
const DEFAULTS: Record<string, { file: string; name: string; mime: string }> = {
  SEYAHAT_IZIN: {
    file: "src/lib/forms/seyahat-izin-belgesi.docx",
    name: "Seyahat izin belgesi (18 yaşından küçükler).docx",
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  },
};

/** Kulübün boş formu (ör. seyahat izin belgesi): kulübün her kullanıcısı indirebilir. */
export async function GET(req: Request, ctx: { params: Promise<{ kind: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Giriş gerekli", { status: 401 });
  const { kind } = await ctx.params;
  const doc = await db.clubDocument.findUnique({ where: { clubId_kind: { clubId: user.clubId, kind } } });
  const def = DEFAULTS[kind];
  const file = doc
    ? { data: Buffer.from(doc.data), name: doc.fileName, mime: doc.mimeType }
    : def
      ? { data: await readFile(path.join(process.cwd(), def.file)), name: def.name, mime: def.mime }
      : null;
  if (!file) return new Response("Bulunamadı", { status: 404 });
  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.mime,
      "Content-Disposition": `${new URL(req.url).searchParams.get("indir") ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
