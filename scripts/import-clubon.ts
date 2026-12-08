/**
 * ClubON dışa aktarım dosyasını Balestra veritabanına aktarır.
 * Kullanım: npm run import:clubon -- <dosya.json> [kulüp-slug]
 * Aynı işlem panelde "Veri aktarımı" sayfasından da yapılabilir.
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { importClubOn, parseClubOnExport } from "../src/lib/import/run";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

async function main() {
  const [file, slug = "balestra"] = process.argv.slice(2);
  if (!file) throw new Error("Dosya yolu verin: npm run import:clubon -- export.json");
  const club = await db.club.findUniqueOrThrow({ where: { slug } });
  const s = await importClubOn(db, club.id, parseClubOnExport(readFileSync(file, "utf8")));
  console.log(`Şube: ${s.branches}, grup: ${s.groups}`);
  console.log(`Sporcu: ${s.members} (aktif ${s.activeMembers})`);
  console.log(`Veli hesabı: ${s.parents} (${s.parentsCreated} yeni, ${s.parentsSkipped} atlandı), e-postası olmayan sporcu: ${s.membersWithoutEmail}`);
  console.log(`Borç kaydı: ${s.invoices} (${s.paid} ödenmiş, ${s.open} açık, ${s.cancelled} iptal), yinelenen ${s.duplicatesSkipped} kayıt atlandı`);
}

main().finally(() => db.$disconnect());
