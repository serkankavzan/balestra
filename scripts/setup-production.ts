/**
 * Yayına alırken (Vercel derlemesi) çalışır: kulübü ve ilk yöneticiyi oluşturur.
 * Yönetici yalnızca ADMIN_EMAIL ve ADMIN_PASSWORD ortam değişkenleri verilmişse ve henüz yoksa açılır.
 * Şifre hiçbir yere yazdırılmaz. Deneme verisi oluşturmaz.
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

async function main() {
  const club = await db.club.upsert({
    where: { slug: "balestra" },
    update: {},
    create: { name: process.env.CLUB_NAME ?? "Balestra Spor", slug: "balestra" },
  });
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    console.log("ADMIN_EMAIL / ADMIN_PASSWORD verilmedi, yönetici oluşturulmadı.");
    return;
  }
  if (password.length < 10) throw new Error("ADMIN_PASSWORD en az 10 karakter olmalı");
  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    console.log("Yönetici zaten var.");
    return;
  }
  await db.user.create({
    data: { clubId: club.id, email, name: "Kulüp Yöneticisi", role: "ADMIN", passwordHash: await bcrypt.hash(password, 12) },
  });
  console.log(`Yönetici oluşturuldu: ${email}`);
}

main().finally(() => db.$disconnect());
