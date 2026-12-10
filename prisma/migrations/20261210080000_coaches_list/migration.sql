-- Serkan 2026-12-10: şubelere göre antrenör listesi. Var olan kayıt (ad ile) güncellenir, yoksa eklenir.
-- Giriş hesabı açılınca (Kullanıcılar › Antrenör) aynı adlı kayda bağlanır.
DO $$
DECLARE
  r RECORD;
  bid TEXT;
  cid TEXT;
  club TEXT;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('Hamed%',  'Hamed Sanaei',   'İstanbul%', 'mavi'),
    ('Reza%',   'Reza Khaledhi',  'İstanbul%', 'turuncu'),
    ('İpek%',   'İpek Özırak',    'İstanbul%', 'pembe'),
    ('Amin%',   'Amin Rezaei',    'İzmir%',    'yesil'),
    ('Güneş%',  'Güneş Darıca',   'İzmir%',    'turkuaz'),
    ('Kemal%',  'Kemal Kurt',     'Ankara%',   'mor'),
    ('Zeynep%', 'Zeynep Kurt',    'Ankara%',   'kirmizi'),
    ('Yağan%',  'Yağan Soykan',   'Ankara%',   'sari')
  ) AS t(pat, full_name, branch_pat, color)
  LOOP
    SELECT id, "clubId" INTO bid, club FROM "Branch" WHERE name LIKE r.branch_pat LIMIT 1;
    CONTINUE WHEN bid IS NULL;
    SELECT id INTO cid FROM "Coach" WHERE "clubId" = club AND name ILIKE r.pat ORDER BY ("userId" IS NOT NULL) DESC, "createdAt" LIMIT 1;
    IF cid IS NULL THEN
      INSERT INTO "Coach" (id, "clubId", "branchId", name, active, color, "photoVersion", "createdAt")
      VALUES ('c' || substr(md5(random()::text || clock_timestamp()::text), 1, 24), club, bid, r.full_name, true, r.color, 0, now());
    ELSE
      UPDATE "Coach" SET name = r.full_name, "branchId" = bid, color = r.color, active = true WHERE id = cid;
      UPDATE "User" SET name = r.full_name WHERE id = (SELECT "userId" FROM "Coach" WHERE id = cid);
    END IF;
    cid := NULL;
  END LOOP;
END $$;
