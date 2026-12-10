-- Serkan 2026-12-10 (test): Hamed hoca, 10.12.2026 Perşembe 16:00 (İstanbul) Duru Kavzan ile onaylı ders; paketten 1 ders düşer.
DO $$
DECLARE cid TEXT; mid TEXT; pid TEXT; uid TEXT; sid TEXT;
  ts TIMESTAMP := TIMESTAMP '2026-12-10 13:00:00'; -- 16:00 İstanbul = 13:00 UTC
BEGIN
  SELECT id INTO cid FROM "Coach" WHERE name ILIKE 'Hamed%' ORDER BY ("userId" IS NOT NULL) DESC LIMIT 1;
  SELECT id INTO mid FROM "Member" WHERE upper("firstName") = 'DURU' AND upper("lastName") = 'KAVZAN' LIMIT 1;
  IF cid IS NULL OR mid IS NULL THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM "CoachSlot" WHERE "coachId" = cid AND "startsAt" = ts AND status <> 'OPEN') THEN RETURN; END IF;
  SELECT p.id INTO pid FROM "LessonPackage" p WHERE p."memberId" = mid
    AND (SELECT count(*) FROM "LessonUse" u WHERE u."packageId" = p.id) < p.total ORDER BY p."createdAt" LIMIT 1;
  IF pid IS NULL THEN RETURN; END IF;
  uid := 'c' || substr(md5(random()::text || clock_timestamp()::text), 1, 24);
  INSERT INTO "LessonUse" (id, "packageId", date, note, "createdAt") VALUES (uid, pid, DATE '2026-12-10', 'Hamed Sanaei · 16:00', now());
  SELECT id INTO sid FROM "CoachSlot" WHERE "coachId" = cid AND "startsAt" = ts;
  IF sid IS NULL THEN
    INSERT INTO "CoachSlot" (id, "coachId", "startsAt", "durationMin", "memberId", status, "bookedAt", "requestedAt", "lessonUseId", "createdAt")
    VALUES ('c' || substr(md5(random()::text || clock_timestamp()::text || 's'), 1, 24), cid, ts, 30, mid, 'CONFIRMED', now(), now(), uid, now());
  ELSE
    UPDATE "CoachSlot" SET "memberId" = mid, status = 'CONFIRMED', "bookedAt" = now(), "lessonUseId" = uid WHERE id = sid;
  END IF;
END $$;
