"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser, STAFF_ROLES } from "@/lib/auth";
import { CLUB_TEMPLATES, DOC_TYPES, MAX_DOC_BYTES } from "@/lib/profile";

export type TemplateState = { error?: string; ok?: string };

/** Yönetici velilerin indireceği boş formu yükler / değiştirir. */
export async function uploadClubTemplate(kind: string, _prev: TemplateState, formData: FormData): Promise<TemplateState> {
  const user = await requireUser(STAFF_ROLES);
  if (!CLUB_TEMPLATES.some((t) => t.key === kind)) return { error: "Geçersiz belge." };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Dosya seçin." };
  if (file.size > MAX_DOC_BYTES) return { error: "Dosya en fazla 4 MB olabilir." };
  const okType = DOC_TYPES.includes(file.type) || /\.(docx?|pdf)$/i.test(file.name);
  if (!okType) return { error: "PDF, Word veya fotoğraf yükleyin." };
  const data = new Uint8Array(await file.arrayBuffer());
  const mimeType = file.type || "application/octet-stream";
  await db.clubDocument.upsert({
    where: { clubId_kind: { clubId: user.clubId, kind } },
    update: { fileName: file.name.slice(0, 150), mimeType, size: file.size, data },
    create: { clubId: user.clubId, kind, fileName: file.name.slice(0, 150), mimeType, size: file.size, data },
  });
  revalidatePath("/panel/belgeler");
  revalidatePath("/veli/profil");
  return { ok: "Yüklendi. Veliler artık indirebilir." };
}

export async function deleteClubTemplate(kind: string) {
  const user = await requireUser(STAFF_ROLES);
  await db.clubDocument.deleteMany({ where: { clubId: user.clubId, kind } });
  revalidatePath("/panel/belgeler");
  revalidatePath("/veli/profil");
}
