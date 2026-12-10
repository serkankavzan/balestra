-- Serkan 2026-12-10: İpek Özırak antrenör hesabı (geçici şifre).
DO $$
DECLARE uid TEXT; club TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM "User" WHERE lower(email) = 'ozirakipek03@gmail.com') THEN RETURN; END IF;
  SELECT id INTO club FROM "Club" ORDER BY "createdAt" LIMIT 1;
  uid := 'c' || substr(md5(random()::text || clock_timestamp()::text), 1, 24);
  INSERT INTO "User" (id, "clubId", email, "passwordHash", name, role, "mustChangePassword", "createdAt")
  VALUES (uid, club, 'ozirakipek03@gmail.com', '$2b$12$QMbtTD21E49lGEbiOFCzxerKAEZ8Rh4JSMKokLEGyGOBJaML0hLGy', 'İpek Özırak', 'TRAINER', true, now());
  UPDATE "Coach" SET "userId" = uid, active = true
  WHERE id = (SELECT id FROM "Coach" WHERE "clubId" = club AND "userId" IS NULL AND name ILIKE 'İpek%' ORDER BY "createdAt" LIMIT 1);
END $$;
