-- Serkan 2026-12-10: grup değişiklikleri. Bu sporcular kendi şubelerinin GRUP-N'ine; Bade Duru Şahinoğlu İzmir GRUP-3'e.
CREATE TEMP TABLE mv (k TEXT, grp TEXT);
INSERT INTO mv VALUES ('ASYA KAYA','GRUP-N'),('ADA DURSUN','GRUP-N'),('DEFNE BAKIR','GRUP-N'),('DORA SAHAN','GRUP-N'),
  ('ELIF ZUMRA AYDIN','GRUP-N'),('KAYRA SAHAN','GRUP-N'),('MERT ANIL ERYASAR','GRUP-N'),('BADE DURU SAHINOGLU','GRUP-3');

UPDATE "Member" m SET "groupId" = g.id
FROM mv, "TrainingGroup" g
WHERE upper(translate(regexp_replace(trim(m."firstName" || ' ' || m."lastName"), '\s+', ' ', 'g'), 'çğıiöşüÇĞİIÖŞÜ', 'cgiiosuCGIIOSU')) = mv.k
  AND g."branchId" = m."branchId" AND g.name LIKE mv.grp || ' %';
DROP TABLE mv;
