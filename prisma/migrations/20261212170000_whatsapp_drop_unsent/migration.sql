-- Serkan 2026-12-12: gönderilmeyen/geri çekilen WhatsApp mesajlarının kaydı tutulmaz
DELETE FROM "WhatsappMessage" WHERE status = 'IPTAL';
