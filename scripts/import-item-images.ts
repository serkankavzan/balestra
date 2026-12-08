/**
 * Yayına alırken çalışır: görseli olmayan Market ürünlerine Klotho mağazasındaki fotoğrafı ekler.
 * Panelden yüklenmiş görsellere dokunmaz. Hata olursa derlemeyi durdurmaz.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { DEFAULT_ITEMS } from "../src/lib/catalog";
import { KLOTHO_IMAGES, klothoUrl } from "./klotho-images";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

async function main() {
  const clubs = await db.club.findMany({ select: { id: true } });
  let added = 0;
  for (const club of clubs) {
    // Varsayılan kalemler henüz oluşmadıysa oluştur
    const data = (["KIYAFET", "EKIPMAN"] as const).flatMap((c) => DEFAULT_ITEMS[c].map((name, i) => ({ clubId: club.id, category: c, name, sort: i })));
    await db.chargeItem.createMany({ data, skipDuplicates: true });
    const items = await db.chargeItem.findMany({ where: { clubId: club.id, imageVersion: null, name: { in: Object.keys(KLOTHO_IMAGES) } } });
    for (const item of items) {
      try {
        const res = await fetch(klothoUrl(KLOTHO_IMAGES[item.name]), { signal: AbortSignal.timeout(15000) });
        const type = res.headers.get("content-type")?.split(";")[0] ?? "";
        if (!res.ok || !["image/jpeg", "image/png", "image/webp"].includes(type)) throw new Error(`${res.status} ${type}`);
        const buf = new Uint8Array(await res.arrayBuffer());
        if (buf.length > 3 * 1024 * 1024) throw new Error("çok büyük");
        await db.$transaction([
          db.chargeItemImage.upsert({ where: { itemId: item.id }, update: { data: buf, mimeType: type }, create: { itemId: item.id, data: buf, mimeType: type } }),
          db.chargeItem.update({ where: { id: item.id }, data: { imageVersion: 1 } }),
        ]);
        added++;
      } catch (e) {
        console.warn(`Görsel alınamadı: ${item.name} (${(e as Error).message})`);
      }
    }
  }
  console.log(`Ürün görselleri: ${added} eklendi.`);
}

main()
  .catch((e) => console.warn("Görsel aktarımı atlandı:", (e as Error).message))
  .finally(() => db.$disconnect());
