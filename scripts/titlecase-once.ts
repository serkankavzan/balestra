/** Mevcut ad/adres kayıtlarını bir kez "Baş Harfi Büyük" yapar (Serkan 2026-12-11). Yedek: arsiv16_* tabloları. */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { TITLE_FIELDS, titleTR } from "../src/lib/titlecase";

const KEY = "titlecase-2026-12-11";
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

async function run(model: "member" | "user" | "coach" | "payment", fields: readonly string[]) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const m = (db as any)[model];
  const rows: Record<string, string | null>[] = await m.findMany({ select: Object.fromEntries([["id", true], ...fields.map((f) => [f, true])]) });
  let changed = 0;
  for (const r of rows) {
    const data: Record<string, string> = {};
    for (const f of fields) { const v = r[f]; if (typeof v === "string") { const t = titleTR(v); if (t !== v) data[f] = t; } }
    if (Object.keys(data).length) { await m.update({ where: { id: r.id }, data }); changed++; }
  }
  return `${model}:${changed}/${rows.length}`;
}

async function main() {
  const done = await db.$queryRaw<{ key: string }[]>`SELECT "key" FROM "one_shot" WHERE "key" = ${KEY}`;
  if (done.length) { console.log("titlecase: zaten yapıldı"); return; }
  const out = [];
  for (const [model, fields] of Object.entries(TITLE_FIELDS)) out.push(await run(model as "member", fields));
  const note = out.join(" ");
  await db.$executeRaw`INSERT INTO "one_shot" ("key","note") VALUES (${KEY}, ${note})`;
  console.log("titlecase:", note);
}

main().finally(() => db.$disconnect());
