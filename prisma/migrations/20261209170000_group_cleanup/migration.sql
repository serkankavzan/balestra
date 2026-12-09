-- Gruplar (Serkan, 2026-12-09): her şubede yalnızca GRUP-1, 2, 3, 4, M, N, Y.
-- 1) Listede olmayan BOŞ gruplar silinir (sporcusu olan gruplara dokunulmaz).
DELETE FROM "TrainingGroup" g
WHERE NOT EXISTS (SELECT 1 FROM "Member" m WHERE m."groupId" = g.id)
  AND g.name NOT IN (
    SELECT 'GRUP-' || k || ' ' || s FROM unnest(ARRAY['1','2','3','4','M','N','Y']) k,
      unnest(ARRAY['ANK','İST','İZM']) s);

-- 2) Eksik gruplar eklenir; aidat aynı şubedeki GRUP-1'den alınır.
INSERT INTO "TrainingGroup" (id, "clubId", "branchId", name, "monthlyFee")
SELECT 'grp_' || md5(b.id || k), b."clubId", b.id, 'GRUP-' || k || ' ' || x.s,
  COALESCE((SELECT g."monthlyFee" FROM "TrainingGroup" g WHERE g."branchId" = b.id ORDER BY (g.name LIKE 'GRUP-1 %') DESC, g.name LIMIT 1), 0)
FROM "Branch" b
JOIN (VALUES ('Ankara%', 'ANK'), ('İstanbul%', 'İST'), ('İzmir%', 'İZM')) x(p, s) ON b.name LIKE x.p
CROSS JOIN unnest(ARRAY['1','2','3','4','M','N','Y']) k
ON CONFLICT ("clubId", name) DO NOTHING;
