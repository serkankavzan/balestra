-- Serkan 2026-12-10: samikosamico@gmail.com veli hesabı, sporcu Duru Kavzan (aktif yapılır).
DO $$
DECLARE uid TEXT; club TEXT; mid TEXT;
BEGIN
  SELECT id INTO club FROM "Club" ORDER BY "createdAt" LIMIT 1;
  SELECT id INTO mid FROM "Member" WHERE upper("firstName") = 'DURU' AND upper("lastName") = 'KAVZAN' ORDER BY (status = 'ACTIVE') DESC, "createdAt" LIMIT 1;
  SELECT id INTO uid FROM "User" WHERE lower(email) = 'samikosamico@gmail.com';
  IF uid IS NULL THEN
    uid := 'c' || substr(md5(random()::text || clock_timestamp()::text), 1, 24);
    INSERT INTO "User" (id, "clubId", email, "passwordHash", name, role, "mustChangePassword", "createdAt")
    VALUES (uid, club, 'samikosamico@gmail.com', '$2b$12$mf5KAxz3rkR8pJ7VQIAOcOX14EUhkOsGQTqbLvMk.i7B9dzIzdBzi', 'Duru Kavzan Velisi', 'PARENT', true, now());
  ELSE
    UPDATE "User" SET "passwordHash" = '$2b$12$mf5KAxz3rkR8pJ7VQIAOcOX14EUhkOsGQTqbLvMk.i7B9dzIzdBzi', "mustChangePassword" = true WHERE id = uid;
    DELETE FROM "Session" WHERE "userId" = uid;
  END IF;
  IF mid IS NOT NULL THEN
    UPDATE "Member" SET status = 'ACTIVE', "leftAt" = NULL, "leftNote" = NULL WHERE id = mid AND status <> 'ACTIVE';
    INSERT INTO "Guardian" ("userId", "memberId", relation) VALUES (uid, mid, 'Veli') ON CONFLICT DO NOTHING;
  END IF;
END $$;
