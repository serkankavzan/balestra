-- Serkan'ın elle düzelttiği Excel ile Luca'ya yüklenen 3 fatura (BLS2026000001532-534): faturası kesildi olarak işaretlenir.
UPDATE "Invoice" SET "lucaNo" = 'BLS2026000001532', "lucaExportedAt" = '2026-12-10 19:00:00', "lucaStatus" = NULL WHERE id = 'cmxhued34002c07jslq2los50' AND "lucaExportedAt" IS NULL;
UPDATE "Invoice" SET "lucaNo" = 'BLS2026000001533', "lucaExportedAt" = '2026-12-10 19:00:00', "lucaStatus" = NULL WHERE id = 'cmxhuf37l002c07jji8qld4fm' AND "lucaExportedAt" IS NULL;
UPDATE "Invoice" SET "lucaNo" = 'BLS2026000001534', "lucaExportedAt" = '2026-12-10 19:00:00', "lucaStatus" = NULL WHERE id = 'cmxhuhuf1001608jtz5ot9sep' AND "lucaExportedAt" IS NULL;
