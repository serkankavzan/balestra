-- Serkan 2026-12-10 22:57: grup adları okunaklı yazılsın.
-- GRUP-1 ANK → Grup 1 Ankara · GRUP-M → Grup M (Minikler) · GRUP-N → Grup N (New) · GRUP-Y → Grup Y (Yetişkinler); İstanbul ve İzmir aynı.
CREATE TEMP TABLE grp_map AS
SELECT g.id, g.name AS old_name,
  'Grup ' || l.letter ||
  CASE l.letter WHEN 'M' THEN ' (Minikler)' WHEN 'N' THEN ' (New)' WHEN 'Y' THEN ' (Yetişkinler)' ELSE '' END ||
  ' ' || CASE c.city WHEN 'ANK' THEN 'Ankara' WHEN 'İST' THEN 'İstanbul' WHEN 'İZM' THEN 'İzmir' END AS new_name
FROM "TrainingGroup" g
CROSS JOIN LATERAL (SELECT substring(g.name FROM '^GRUP-([0-9A-Z]) ') AS letter) l
CROSS JOIN LATERAL (SELECT substring(g.name FROM ' (ANK|İST|İZM)$') AS city) c
WHERE l.letter IS NOT NULL AND c.city IS NOT NULL;

CREATE TABLE IF NOT EXISTS arsiv8_group_names AS SELECT * FROM grp_map;

UPDATE "TrainingGroup" g SET name = m.new_name FROM grp_map m WHERE g.id = m.id;

-- Borç açıklamalarındaki eski grup adları da yenisiyle değişir (ör. "Aralık 2026 aidatı · GRUP-1 ANK")
UPDATE "Invoice" i SET description = replace(i.description, m.old_name, m.new_name)
FROM grp_map m WHERE i.description LIKE '%' || m.old_name || '%';

DROP TABLE grp_map;
