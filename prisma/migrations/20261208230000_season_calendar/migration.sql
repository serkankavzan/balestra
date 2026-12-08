-- Müsabaka serisi ve yaş kategorisi; grupların haftalık ders programı
ALTER TABLE "Event" ADD COLUMN "series" TEXT;
ALTER TABLE "Event" ADD COLUMN "ageGroup" TEXT;
ALTER TABLE "TrainingGroup" ADD COLUMN "schedule" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- 2026-2027 kılıç sezonu (TEF 2026-2027 Sezonu Takvim Taslağı v3): TEF, EFC, FIE ve Sabre Circuit
INSERT INTO "Event" ("id", "clubId", "kind", "title", "startsAt", "endDate", "scope", "series", "ageGroup", "location", "note")
SELECT v.pid || c.id, c.id, 'MUSABAKA', v.title, (v.s || 'T00:00:00+03:00')::timestamptz, v.e::date, v.scope, v.series, v.age, v.loc, 'TEF taslak takvimi; talimatlar yayınlanınca kesinleşir.'
FROM "Club" c CROSS JOIN (VALUES
('sez27_00_', '2026-09-01', '2026-09-09', '1-2-3. Federasyon Kupası', 'TEF', 'ULUSAL', 'Yıldız · Genç · Büyük', 'Belirlenecek'),
('sez27_01_', '2026-09-12', '2026-09-13', 'Nürnberg Satellite (Kadın)', 'FIE', 'ULUSLARARASI', 'Büyükler', 'Nürnberg'),
('sez27_02_', '2026-09-12', '2026-09-13', 'Gent Satellite (Erkek)', 'FIE', 'ULUSLARARASI', 'Büyükler', 'Gent'),
('sez27_03_', '2026-09-19', '2026-09-20', 'İstanbul Satellite (Kadın)', 'FIE', 'ULUSLARARASI', 'Büyükler', 'İstanbul'),
('sez27_04_', '2026-09-19', '2026-09-20', 'Sofya Satellite (Erkek)', 'FIE', 'ULUSLARARASI', 'Büyükler', 'Sofya'),
('sez27_05_', '2026-10-03', '2026-10-04', 'U14 & U17 Sabre Circuit İstanbul', 'CIRCUIT', 'ULUSLARARASI', 'U14 · Yıldız', 'İstanbul'),
('sez27_06_', '2026-10-10', '2026-10-11', 'Taşkent Dünya Kupası', 'FIE', 'ULUSLARARASI', 'Gençler', 'Taşkent'),
('sez27_07_', '2026-10-17', '2026-10-18', 'Federasyon Kupası', 'TEF', 'ULUSAL', 'U10 · U12 · U14', 'Belirlenecek'),
('sez27_08_', '2026-10-17', '2026-10-18', 'Oran Dünya Kupası', 'FIE', 'ULUSLARARASI', 'Büyükler', 'Oran'),
('sez27_09_', '2026-10-24', '2026-10-25', 'Oran Dünya Kupası', 'FIE', 'ULUSLARARASI', 'Gençler', 'Oran'),
('sez27_10_', '2026-10-31', '2026-11-01', 'Sofya EFC Kadet Circuit', 'EFC', 'ULUSLARARASI', 'Yıldızlar', 'Sofya'),
('sez27_11_', '2026-11-05', '2026-11-08', 'Budapeşte Dünya Kupası (Kadın)', 'FIE', 'ULUSLARARASI', 'Gençler', 'Budapeşte'),
('sez27_12_', '2026-11-05', '2026-11-08', 'Dormagen Dünya Kupası (Erkek)', 'FIE', 'ULUSLARARASI', 'Gençler', 'Dormagen'),
('sez27_13_', '2026-11-14', '2026-11-15', 'Kahire Dünya Kupası', 'FIE', 'ULUSLARARASI', 'Büyükler', 'Kahire'),
('sez27_14_', '2026-11-21', '2026-11-22', 'Budapeşte EFC Kadet Circuit', 'EFC', 'ULUSLARARASI', 'Yıldızlar', 'Budapeşte'),
('sez27_15_', '2026-11-27', '2026-11-29', 'Türkiye Şampiyonası', 'TEF', 'ULUSAL', 'Yıldız · Genç · Büyük', 'Belirlenecek'),
('sez27_16_', '2026-12-05', '2026-12-06', 'Orleans Grand Prix', 'FIE', 'ULUSLARARASI', 'Büyükler', 'Orleans'),
('sez27_17_', '2026-12-12', '2026-12-13', 'Eislingen EFC Kadet Circuit', 'EFC', 'ULUSLARARASI', 'Yıldızlar', 'Eislingen'),
('sez27_18_', '2026-12-19', '2026-12-20', 'Türkiye Kupası', 'TEF', 'ULUSAL', 'U10 · U12 · U14', 'Belirlenecek'),
('sez27_19_', '2026-12-26', '2026-12-27', 'Türkiye Kupası', 'TEF', 'ULUSAL', 'Yıldız · Genç', 'Belirlenecek'),
('sez27_20_', '2026-12-26', '2026-12-27', 'Federasyon Kupası', 'TEF', 'ULUSAL', 'Büyükler', 'Belirlenecek'),
('sez27_21_', '2027-01-09', '2027-01-10', 'Dünya Kupası (yeri belirlenecek)', 'FIE', 'ULUSLARARASI', 'Gençler', 'Belirlenecek'),
('sez27_22_', '2027-01-16', '2027-01-17', 'Tunus Grand Prix', 'FIE', 'ULUSLARARASI', 'Büyükler', 'Tunus'),
('sez27_23_', '2027-01-23', '2027-01-24', 'Plovdiv Dünya Kupası', 'FIE', 'ULUSLARARASI', 'Gençler', 'Plovdiv'),
('sez27_24_', '2027-01-30', '2027-01-31', 'Dünya Kupası (yeri belirlenecek)', 'FIE', 'ULUSLARARASI', 'Büyükler', 'Belirlenecek'),
('sez27_25_', '2027-02-01', '2027-02-09', 'Yıldız ve Genç Avrupa Şampiyonası', 'EFC', 'ULUSLARARASI', 'Yıldız · Genç', 'Belirlenecek'),
('sez27_26_', '2027-02-20', '2027-02-21', 'Türkiye Şampiyonası', 'TEF', 'ULUSAL', 'U10 · U12 · U14', 'Belirlenecek'),
('sez27_27_', '2027-02-20', '2027-02-21', 'Atina Dünya Kupası (Kadın)', 'FIE', 'ULUSLARARASI', 'Büyükler', 'Atina'),
('sez27_28_', '2027-02-20', '2027-02-21', 'Padova Dünya Kupası (Erkek)', 'FIE', 'ULUSLARARASI', 'Büyükler', 'Padova'),
('sez27_29_', '2027-03-20', '2027-03-21', 'Sofya Dünya Kupası (Kadın)', 'FIE', 'ULUSLARARASI', 'Büyükler', 'Sofya'),
('sez27_30_', '2027-03-20', '2027-03-21', 'Budapeşte Dünya Kupası (Erkek)', 'FIE', 'ULUSLARARASI', 'Büyükler', 'Budapeşte'),
('sez27_31_', '2027-03-27', '2027-03-28', 'Türkiye Kupası', 'TEF', 'ULUSAL', 'Büyükler', 'Belirlenecek'),
('sez27_32_', '2027-04-10', '2027-04-18', 'Yıldız ve Genç Dünya Şampiyonası', 'FIE', 'ULUSLARARASI', 'Yıldız · Genç', 'Tallinn'),
('sez27_33_', '2027-04-21', '2027-04-30', 'Çocuk Kupası', 'TEF', 'ULUSAL', 'U10 · U12 · U14', 'Antalya'),
('sez27_34_', '2027-05-01', '2027-05-02', 'Seul Grand Prix', 'FIE', 'ULUSLARARASI', 'Büyükler', 'Seul'),
('sez27_35_', '2027-05-08', '2027-05-09', 'Federasyon Kupası', 'TEF', 'ULUSAL', 'Yıldız · Genç', 'Belirlenecek'),
('sez27_36_', '2027-06-05', '2027-06-06', 'Federasyon Kupası', 'TEF', 'ULUSAL', 'U10 · U12 · U14', 'Belirlenecek'),
('sez27_37_', '2027-06-19', '2027-06-27', 'Büyükler Avrupa Şampiyonası', 'EFC', 'ULUSLARARASI', 'Büyükler', 'İstanbul'),
('sez27_38_', '2027-07-17', '2027-07-25', 'Büyükler Dünya Şampiyonası', 'FIE', 'ULUSLARARASI', 'Büyükler', 'Taşkent')
) AS v(pid, s, e, title, series, scope, age, loc)
ON CONFLICT ("id") DO NOTHING;
