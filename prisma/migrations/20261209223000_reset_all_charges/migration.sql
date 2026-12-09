-- 1 Ocak 2027'de sıfırdan başlangıç (Serkan, 2026-12-09): tüm borç ve ödeme kayıtları silinir,
-- sadece kişisel kayıtlar kalır. Geçmiş borçlar sporcu sayfasından "Geçmişe Ait Borç" olarak elle girilecek.
-- Önce yedek: arsiv_invoice / arsiv_payment tablolarına eklenir.
INSERT INTO "arsiv_invoice" SELECT * FROM "Invoice";
INSERT INTO "arsiv_payment" SELECT * FROM "Payment";
DELETE FROM "Invoice";
DELETE FROM "Payment";
