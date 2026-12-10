-- Serkan 2026-12-10: tüm borç / ödeme / bakiye kayıtları sıfırlanır. Kalan tek borçlar:
-- Ada Tekinel 13.500 Aralık aidatı, Ada Bozer 5.500 Aralık aidatı, Pamir Ercan 2.750 kıyafet (Luca BLS2026000001532-534).
-- Önce tam yedek: arsiv3_invoice / arsiv3_payment / arsiv3_invoice_part.
CREATE TABLE IF NOT EXISTS arsiv3_invoice AS SELECT * FROM "Invoice";
CREATE TABLE IF NOT EXISTS arsiv3_payment AS SELECT * FROM "Payment";
CREATE TABLE IF NOT EXISTS arsiv3_invoice_part AS SELECT * FROM "InvoicePart";

CREATE TEMP TABLE keep_inv (id TEXT PRIMARY KEY);
INSERT INTO keep_inv VALUES ('cmxhued34002c07jslq2los50'), ('cmxhuf37l002c07jji8qld4fm'), ('cmxhuhuf1001608jtz5ot9sep');

-- Kalan 3 borç: ödeme bağlantısı ve kısmi ödemeler sıfırlanır, açık borç olarak kalır.
UPDATE "Invoice" SET "paymentId" = NULL, "paidPart" = 0, "status" = 'OPEN', "paidAt" = NULL WHERE id IN (SELECT id FROM keep_inv);

DELETE FROM "InvoicePart";
UPDATE "Invoice" SET "paymentId" = NULL WHERE "paymentId" IS NOT NULL;
DELETE FROM "Invoice" WHERE id NOT IN (SELECT id FROM keep_inv);
DELETE FROM "Payment";

DROP TABLE keep_inv;
