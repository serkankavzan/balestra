-- Baş harf büyük dönüşümü öncesi yedek (Serkan 2026-12-11). Dönüşümü scripts/titlecase-once.ts bir kez yapar.
CREATE TABLE "arsiv16_member_names" AS SELECT "id","firstName","lastName","school","address","workAddress","motherName","fatherName","emergencyName","emergencyRelation" FROM "Member";
CREATE TABLE "arsiv16_user_names" AS SELECT "id","name" FROM "User";
CREATE TABLE "arsiv16_coach_names" AS SELECT "id","name" FROM "Coach";
CREATE TABLE "arsiv16_payment_payer" AS SELECT "id","payerName" FROM "Payment";
CREATE TABLE IF NOT EXISTS "one_shot" ("key" TEXT PRIMARY KEY, "at" TIMESTAMP NOT NULL DEFAULT now(), "note" TEXT);
