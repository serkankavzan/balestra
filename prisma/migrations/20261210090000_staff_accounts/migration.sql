-- Serkan 2026-12-10: antrenör ve yönetici giriş hesapları (geçici şifre, ilk girişte değiştirilir).
-- E-posta zaten kayıtlıysa o hesaba dokunulmaz.
DO $$
DECLARE r RECORD; uid TEXT; club TEXT;
BEGIN
  SELECT id INTO club FROM "Club" ORDER BY "createdAt" LIMIT 1;
  FOR r IN SELECT * FROM (VALUES
    ('Hamed Sanaei','hsanayi8@gmail.com','TRAINER','$2b$12$opCXaD3zJKYnMLii6.5q1eIuRdcKFu6YZePMK0x1n15M9.PsKnGDq','Hamed%'),
    ('Reza Khaledhi','reza.balestra@gmail.com','TRAINER','$2b$12$CzNq9pMI1N2oQjEGQ6jiIeDdhrVGmrMX501xViZlULwihsb8JTsX.','Reza%'),
    ('Amin Rezaei','aminrezaei650@gmail.com','TRAINER','$2b$12$I4z22vybgETBF8DAouhxueE/4ScQ33mQ4.gs3.bId.75lMbwHCB3S','Amin%'),
    ('Kemal Kurt','kemalardakurt@gmail.com','TRAINER','$2b$12$c.KQrvV/YiLp58IgsP9cH.GcW.cFmbaI/3R0b8v/UPsTyMjAOz0jG','Kemal%'),
    ('Zeynep Kurt','zeynepkurt0855@gmail.com','TRAINER','$2b$12$JutKaF7rycp8nWJMhOIBo.UbeRvHfNIbeL/AN04EE1DyYa7bc4wI6','Zeynep%'),
    ('Yağan Soykan','yagansoykan@windowslive.com','TRAINER','$2b$12$rmN2sOq4eVmcgIFBhIOT3ellB25Ro.hz.aRHfc5LzWdE1Zdu.YfDO','Yağan%'),
    ('Ebru Kavzan','ebrukavzan@gmail.com','ADMIN','$2b$12$xLy993TCsBisNFoBvEadA.NrRmr8/aPfDbeqT4yFyA8Bww2FmFE/i',NULL)
  ) AS t(name, email, role, hash, coach_pat)
  LOOP
    CONTINUE WHEN EXISTS (SELECT 1 FROM "User" WHERE lower(email) = lower(r.email));
    uid := 'c' || substr(md5(random()::text || clock_timestamp()::text), 1, 24);
    INSERT INTO "User" (id, "clubId", email, "passwordHash", name, role, "mustChangePassword", "createdAt")
    VALUES (uid, club, r.email, r.hash, r.name, r.role::"Role", true, now());
    IF r.coach_pat IS NOT NULL THEN
      UPDATE "Coach" SET "userId" = uid, active = true
      WHERE id = (SELECT id FROM "Coach" WHERE "clubId" = club AND "userId" IS NULL AND name ILIKE r.coach_pat ORDER BY "createdAt" LIMIT 1);
    END IF;
  END LOOP;
END $$;
