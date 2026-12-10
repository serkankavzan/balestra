-- Serkan 2026-12-10: "eşleşmeyen herkesi çıkart". Üç şubenin güncel grup listesinde olmayan aktif sporcular
-- "Sporcu Ayrıldı" gibi pasife alınır (silinmez; borç/ödeme geçmişi kalır, veli portalından düşer).
CREATE TEMP TABLE keep_names(n text);
INSERT INTO keep_names VALUES ('DURU KAVZAN'),('ADA DURSUN'),('ADAM YILMAZ'),('ALEN PARS SARAÇER'),('ALİ ARJEN MEMİŞ'),('ASYA DOKUZLARDAN'),('ASYA KAYA'),('AYAZ ŞEN'),('AYŞE MİNA TORUN'),('BARTU TEMELATMA'),('BEGÜM BEYAZAY'),('BERK EREN APAYDIN'),('BURAK BEYAZAY'),('BURAK ÖZGER'),('DEFNE AVZEM BOSTANCİ'),('DEFNE AVZEM BOSTANCI'),('DEFNE BAKIR'),('DEFNE BAKAR'),('DENİZ SAHRA YEŞİLDAL'),('DENİZ YEŞİLADA'),('DENİZ ÖZDEMİR'),('DERİN MİNA ÇELİK'),('DORA ŞAHAN'),('EGE GÜNKUT'),('ELİF NİL TORUN'),('ELİF ZÜMRA AYDIN'),('ENES ÖZGER'),('ERDEM TAHA KURTULAN'),('ESMA GÜLER'),('EYLÜL KARYA CEYLAN'),('GAYE UZUNHÜSEYİNOĞLU'),('GAYE UZUN HÜSEYİNOĞLU'),('GÖKTUĞ ÇAĞLAR'),('GÜVEN DORUK TÜRKİLERİ'),('KAAN LÜTFİ SATICI'),('KAAN ÖNEL'),('KARTAL DEMİRÇAPAR'),('KARTAL DEMİRCAPAL'),('KAYA KALENDER'),('KAYA ONUR KALENDER'),('KAYRA ŞAHAN'),('KAYRA ŞENER'),('LAYLA KILAF'),('LEYLİ KILAF'),('MERT ANIL ERYAŞAR'),('MERİÇ BİLGE OCAK'),('MURAT KOCAOĞLU'),('NOYAN SİVASLI'),('ORHAN YILMAZ'),('OĞUZ KALENDER'),('RÜZGAR AYAZ'),('RÜZGAR DENİZ BAŞIMOĞLU'),('RÜZGAR DENİZ BAŞİMOĞLU'),('RÜZGAR KÜÇÜK'),('SARP ÖZDEMİR'),('SERRA MEMİŞ'),('YAHYA HASAN GÜLAÇAR'),('YAVUZ SELİM YEŞİLDAL'),('YUSUF KABA'),('DEMİR DEMİRKOL'),('BİLGE BİLGEMAN'),('ADA BOZER'),('ADA DOĞA DÖKMEN'),('ALİN İPEK TAŞ'),('ARYA ÖZŞAHİN'),('BADE DURU ŞAHİNOĞLU'),('BADE ŞAHİNOĞLU'),('BEREN KÜREK'),('BERRA KÜREK'),('CEYLİN ÇINAR'),('DEMİR ÇIRPAN'),('DENİZ DARICA'),('DENİZ DEVRİM AKÇADAĞ'),('DERİN KAPKIN'),('DURU ŞENHAN'),('EGE ONUNCUYIL'),('EYLÜL ÇIRPAN'),('EZGİ KAYA'),('GÖKDENİZ AREL ARSLAN'),('GÖKTÜRK UÇAK'),('HAYAT GÜNDOĞAN'),('LOTUS MİNA YILDIZ'),('MİNA YILDIZ'),('MEHMET AKİF SÖYLEMEZ'),('MEHMET KAAN BURKAN'),('MEHMET KAYRA SİYAMOĞLU'),('KAYRA SİYAMOĞLU'),('MEHMET YAMAN ERASLAN'),('NAZ ECE KABAOĞLU'),('NİL ÇOKAL'),('NİLDA ATALAY'),('VOLGA PERİ ALTINER'),('YUSUF CİHAN ATAKER'),('YUSUF EGE ARIKAN'),('ADA TEKİNEL'),('ARDA BARUTÇU'),('ELİF ÇINAR KOÇAK'),('KAMİL OZAN GÜVEN'),('NEHİR YALDIZ'),('RENGİN BOZKUŞ'),('TOPRAK YAMAK'),('ÇINAR BAŞER'),('DEFNE BARUTÇU'),('AHMET KEREM TOKER'),('KEREM TOKER'),('ALİN GÜVEN'),('AYŞE ZEHRA KİŞİSEL'),('AYŞEM CEMRE AKSU'),('DENİZ YAVUZ'),('EGE AVŞAR'),('ELİF BEREN MACUN'),('EREN ERGÜVEN'),('TOPRAK ALEVER'),('TUNA YILDIRIM'),('ZEYNEP DEFNE ÜSTÜN'),('ÖZGÜR KAAN'),('ASYA YENİ'),('BİLGE İLAY ALBAYRAK'),('DEVA SU YILMAZ'),('GÜNEŞ ÇALIŞ'),('KAYA ÖZKÖK'),('MELİSA EVİRGEN'),('PAMİR ERCAN'),('TOPRAK ACAR'),('URAS AYYILDIZ'),('YAĞMUR TATAR'),('ÖYKÜ KARAGÖZLÜ'),('AHMET BULUT KOCAMAN'),('DİLŞAH EREN'),('LİKYA NİL COŞKUN'),('YAMAN LOKMANOĞLU'),('ZEYNEP DOĞA ÖZEN'),('FATİH YAVUZ');

CREATE TEMP TABLE gone AS
SELECT m.id FROM "Member" m
WHERE m.status = 'ACTIVE'
  AND upper(regexp_replace(trim(m."firstName" || ' ' || m."lastName"), '\s+', ' ', 'g')) NOT IN (SELECT n FROM keep_names);

UPDATE "Member" SET status = 'PASSIVE', "leftAt" = DATE '2026-12-10', "endDate" = DATE '2026-12-10',
  "leftNote" = 'Güncel grup listesinde yok (10.12.2026)'
WHERE id IN (SELECT id FROM gone);

UPDATE "Invoice" SET status = 'CANCELLED'
WHERE "memberId" IN (SELECT id FROM gone) AND status = 'OPEN' AND "dueDate" > DATE '2026-12-31';

-- Başka aktif sporcusu kalmayan velilerin oturumlarını kapat.
DELETE FROM "Session" s WHERE s."userId" IN (
  SELECT g."userId" FROM "Guardian" g WHERE g."memberId" IN (SELECT id FROM gone)
) AND NOT EXISTS (
  SELECT 1 FROM "Guardian" g2 JOIN "Member" m2 ON m2.id = g2."memberId"
  WHERE g2."userId" = s."userId" AND m2.status = 'ACTIVE'
);
DROP TABLE gone; DROP TABLE keep_names;
