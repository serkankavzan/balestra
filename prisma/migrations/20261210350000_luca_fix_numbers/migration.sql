-- Serkan 2026-12-10: Luca'da kesilenler BLS2026000001532 = Ada Tekinel, 1533 = Pamir Ercan. Ada Bozer 1534 ile kesilecek; sonra 1535'ten devam.
UPDATE "Invoice" SET "lucaNo" = NULL, "lucaPrevNo" = NULL
WHERE id IN ('cmxhued34002c07jslq2los50', 'cmxhuf37l002c07jji8qld4fm', 'cmxhuhuf1001608jtz5ot9sep');
UPDATE "Invoice" SET "lucaNo" = 'BLS2026000001532', "lucaExportedAt" = COALESCE("lucaExportedAt", '2026-12-10 19:00:00'), "lucaStatus" = NULL WHERE id = 'cmxhuf37l002c07jji8qld4fm';
UPDATE "Invoice" SET "lucaNo" = 'BLS2026000001533', "lucaExportedAt" = COALESCE("lucaExportedAt", '2026-12-10 19:00:00'), "lucaStatus" = NULL WHERE id = 'cmxhuhuf1001608jtz5ot9sep';
UPDATE "Invoice" SET "lucaNo" = 'BLS2026000001534', "lucaExportedAt" = NULL, "lucaStatus" = 'CUT' WHERE id = 'cmxhued34002c07jslq2los50';
