-- Kulübün 3 şubesi: İstanbul Beylikdüzü, Ankara ODTÜ, İzmir Bayraklı.
-- Eski sistemden gelen eski adlar bu şubelere bağlanır, fazla şube (İzmir Halkapınar) birleştirilip silinir.
DO $$
DECLARE
  r RECORD;
  target TEXT;
  target_id TEXT;
BEGIN
  FOR r IN SELECT id, "clubId", name FROM "Branch" LOOP
    target := CASE split_part(upper(r.name), ' ', 1)
      WHEN 'İSTANBUL' THEN 'İstanbul Beylikdüzü'
      WHEN 'ANKARA' THEN 'Ankara ODTÜ'
      WHEN 'İZMİR' THEN 'İzmir Bayraklı'
      ELSE NULL END;
    IF target IS NULL OR r.name = target THEN CONTINUE; END IF;
    SELECT id INTO target_id FROM "Branch" WHERE "clubId" = r."clubId" AND name = target;
    IF target_id IS NULL THEN
      UPDATE "Branch" SET name = target WHERE id = r.id;
    ELSE
      UPDATE "Member" SET "branchId" = target_id WHERE "branchId" = r.id;
      UPDATE "TrainingGroup" SET "branchId" = target_id WHERE "branchId" = r.id;
      DELETE FROM "Branch" WHERE id = r.id;
    END IF;
  END LOOP;
END $$;
