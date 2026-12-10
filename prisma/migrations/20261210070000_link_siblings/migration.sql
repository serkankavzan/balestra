-- Serkan 2026-12-10: veli hesabı olmayan sporcular, aynı şubedeki kardeşinin (ya da ailesinin) veli hesabına bağlanır.
WITH pairs(child, sibling) AS (VALUES
  ('ALİN GÜVEN','KAMİL OZAN GÜVEN'),
  ('BEREN KÜREK','BERRA KÜREK'),
  ('BURAK ÖZGER','ENES ÖZGER'),
  ('DEFNE BARUTÇU','ARDA BARUTÇU'),
  ('DEMİR ÇIRPAN','EYLÜL ÇIRPAN'),
  ('DENİZ SAHRA YEŞİLDAL','YAVUZ SELİM YEŞİLDAL'),
  ('ELİF NİL TORUN','AYŞE MİNA TORUN'),
  ('FATİH YAVUZ','DENİZ YAVUZ'),
  ('KAYRA ŞAHAN','DORA ŞAHAN'),
  ('LEYLİ KILAF','LAYLA KILAF'),
  ('ORHAN YILMAZ','ADAM YILMAZ'),
  ('OĞUZ KALENDER','KAYA KALENDER'),
  ('SERRA MEMİŞ','ALİ ARJEN MEMİŞ')
)
INSERT INTO "Guardian" ("userId", "memberId", "relation")
SELECT DISTINCT g."userId", c.id, g."relation"
FROM pairs p
JOIN "Member" c ON upper(c."firstName" || ' ' || c."lastName") = p.child AND c.status = 'ACTIVE'
JOIN "Member" s ON upper(s."firstName" || ' ' || s."lastName") = p.sibling AND s."branchId" = c."branchId" AND s.id <> c.id
JOIN "Guardian" g ON g."memberId" = s.id
ON CONFLICT DO NOTHING;
