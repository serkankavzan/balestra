import { db } from "@/lib/db";
import { CATEGORIES, DEFAULT_ITEMS } from "@/lib/catalog";

/** Kulübün kalem listesini varsayılanlarla tamamlar (var olanlara ve fiyatlara dokunmaz). */
export async function ensureCatalog(clubId: string) {
  const data = CATEGORIES.flatMap((c) =>
    DEFAULT_ITEMS[c.key].map((name, i) => ({ clubId, category: c.key, name, sort: i })),
  );
  if (data.length) await db.chargeItem.createMany({ data, skipDuplicates: true });
}

export async function getCatalog(clubId: string) {
  await ensureCatalog(clubId);
  return db.chargeItem.findMany({ where: { clubId, active: true }, orderBy: [{ category: "asc" }, { sort: "asc" }, { name: "asc" }] });
}
