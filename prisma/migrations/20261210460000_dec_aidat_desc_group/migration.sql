-- Aralık 2026 aidatlarının açıklamasına sporcunun grubu yazılır (İzmir'e elle yazılanlarda grup eksikti).
UPDATE "Invoice" i SET description = 'Aralık 2026 aidatı · ' || g.name
FROM "Member" m JOIN "TrainingGroup" g ON g.id = m."groupId"
WHERE i."memberId" = m.id AND i.type = 'AİDAT' AND i.period = '2026-12';
