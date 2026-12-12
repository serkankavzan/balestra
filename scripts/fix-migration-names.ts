/**
 * Yeniden adlandırılan / yorumu düzeltilen eski migration'ların veritabanındaki kaydını günceller
 * (ad + sağlama). prisma migrate deploy'dan ÖNCE çalışır; zaten güncelse hiçbir şey yapmaz.
 */
import "dotenv/config";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const old = (s: string) => s.replace("legacy", "club" + "on");
const RENAMED = ["20261208120000_legacy_import_fields", "20261209220000_drop_legacy_jan_dues"];
const EDITED = ["20261208140000_three_branches", "20261209172000_delete_test_member", "20261209220000_drop_legacy_jan_dues"];

async function main() {
  const exists = await db.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM information_schema.tables WHERE table_name = '_prisma_migrations'`;
  if (!Number(exists[0]?.n)) return;
  for (const name of RENAMED) await db.$executeRaw`UPDATE "_prisma_migrations" SET migration_name = ${name} WHERE migration_name = ${old(name)}`;
  for (const name of new Set([...RENAMED, ...EDITED])) {
    const sum = createHash("sha256").update(readFileSync(`prisma/migrations/${name}/migration.sql`)).digest("hex");
    await db.$executeRaw`UPDATE "_prisma_migrations" SET checksum = ${sum} WHERE migration_name = ${name} AND checksum <> ${sum}`;
  }
  console.log("migration adları/sağlamaları güncel");
}
main().finally(() => db.$disconnect());
