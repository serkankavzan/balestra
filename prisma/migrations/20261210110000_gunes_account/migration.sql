-- Serkan 2026-12-10: Güneş Darıca antrenör hesabı (geçici şifre).
DO $$
DECLARE uid TEXT; club TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM "User" WHERE lower(email) = 'gunesdarica1@gmail.com') THEN RETURN; END IF;
  SELECT id INTO club FROM "Club" ORDER BY "createdAt" LIMIT 1;
  uid := 'c' || substr(md5(random()::text || clock_timestamp()::text), 1, 24);
  INSERT INTO "User" (id, "clubId", email, "passwordHash", name, phone, role, "mustChangePassword", "createdAt")
  VALUES (uid, club, 'gunesdarica1@gmail.com', '$2b$12$lGT9h/YOKBD/AR3d41/9YOYxLHsqDioYqMRQ/FtyxBfoEcagShYRu', 'Güneş Darıca', '+905547071536', 'TRAINER', true, now());
  UPDATE "Coach" SET "userId" = uid, active = true, phone = COALESCE(phone, '+905547071536')
  WHERE id = (SELECT id FROM "Coach" WHERE "clubId" = club AND "userId" IS NULL AND name ILIKE 'Güneş%' ORDER BY "createdAt" LIMIT 1);
END $$;
