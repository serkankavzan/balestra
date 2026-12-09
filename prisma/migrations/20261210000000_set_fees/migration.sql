-- Sözleşme aidatları (Serkan, 2026-12-09, geçici): İzmir 11.500 TL, İstanbul ve Ankara 13.500 TL;
-- Ada Doğa Dökmen ve Deniz Darıca (İzmir) 0 TL (aidat yazılmaz). Grup ücretleri de aynı şekilde.
UPDATE "Member" m SET "monthlyFee" = CASE WHEN b.name LIKE 'İzmir%' THEN 11500 ELSE 13500 END
FROM "Branch" b WHERE b.id = m."branchId";
UPDATE "TrainingGroup" g SET "monthlyFee" = CASE WHEN b.name LIKE 'İzmir%' THEN 11500 ELSE 13500 END
FROM "Branch" b WHERE b.id = g."branchId";
UPDATE "Member" SET "monthlyFee" = 0
WHERE ("firstName" = 'ADA DOĞA' AND "lastName" = 'DÖKMEN') OR ("firstName" = 'DENİZ' AND "lastName" = 'DARICA');
