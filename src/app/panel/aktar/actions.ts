"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { importClubOn, parseClubOnExport, type ImportSummary } from "@/lib/import/run";

export type ImportState = { error?: string; summary?: ImportSummary };

export async function importClubOnFile(_prev: ImportState, formData: FormData): Promise<ImportState> {
  const user = await requireUser(["ADMIN"]);
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Lütfen ClubON dışa aktarım dosyasını seçin." };
  let data;
  try {
    data = parseClubOnExport(await file.text());
  } catch {
    return { error: "Dosya okunamadı. ClubON'dan alınan .json dosyasını seçtiğinizden emin olun." };
  }
  const summary = await importClubOn(db, user.clubId, data);
  revalidatePath("/panel", "layout");
  return { summary };
}
