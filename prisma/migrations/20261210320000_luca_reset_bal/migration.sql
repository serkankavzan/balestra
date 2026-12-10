-- BAL önekli eski Excel'ler Luca'ya yüklenemedi (format hatası); bu kalemler yeniden "Kesilecek" bölümüne alınır, BLS numarası alacaklar.
UPDATE "Invoice" SET "lucaNo" = NULL, "lucaExportedAt" = NULL, "lucaStatus" = 'CUT', "lucaPrevNo" = NULL
WHERE "lucaNo" LIKE 'BAL%';
