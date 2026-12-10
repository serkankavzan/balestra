-- Serkan 2026-12-10 22:49: Yusuf Ege Arıkan, Hayat Gündoğan'ın kardeşi; aynı veli hesabında (esra@mahmutarikanboya.com) görünsün.
INSERT INTO "Guardian" ("userId", "memberId", "relation")
SELECT u.id, m.id, 'Anne'
FROM "User" u, "Member" m
WHERE lower(u.email) = 'esra@mahmutarikanboya.com' AND m.id = 'cmxeq18mq002807if5717adsz'
ON CONFLICT ("userId", "memberId") DO NOTHING;
