-- Serkan 2026-12-10: güncel şube grup listeleri.
-- İstanbul: Grup Y listesindeki sporcular (önceden Grup N) Grup Y'ye.
UPDATE "Member" m SET "groupId" = g.id
FROM "TrainingGroup" g JOIN "Branch" b ON b.id = g."branchId"
WHERE g.name = 'GRUP-Y İST' AND m."branchId" = b.id AND m.status = 'ACTIVE'
  AND upper(m."firstName" || ' ' || m."lastName") IN (
    'ADA DURSUN','ASYA KAYA','DEFNE BAKIR','DEFNE BAKAR','DORA ŞAHAN','ELİF ZÜMRA AYDIN','KAYRA ŞAHAN',
    'MERT ANIL ERYAŞAR','BİLGE BİLGEMAN','DEMİR DEMİRKOL','MURAT KOCAOĞLU','SERRA MEMİŞ','ESMA GÜLER');
-- Ankara: Defne Barutçu Grup 2 → Grup 1.
UPDATE "Member" m SET "groupId" = g.id
FROM "TrainingGroup" g JOIN "Branch" b ON b.id = g."branchId"
WHERE g.name = 'GRUP-1 ANK' AND m."branchId" = b.id AND m.status = 'ACTIVE'
  AND upper(m."firstName" || ' ' || m."lastName") = 'DEFNE BARUTÇU';
