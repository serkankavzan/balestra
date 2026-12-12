-- Eski sistemin adı hiçbir veride kalmasın (Serkan 2026-12-12): tüm metin kolonlarında geçen ad "eski sistem" olur.
DO $$
DECLARE r record; pat text := 'club' || ' ?' || 'on';
BEGIN
  FOR r IN SELECT table_name, column_name FROM information_schema.columns
           WHERE table_schema = 'public' AND data_type IN ('text', 'character varying') AND table_name <> '_prisma_migrations'
  LOOP
    EXECUTE format('UPDATE %I SET %I = regexp_replace(%I, %L, %L, %L) WHERE %I ~* %L',
      r.table_name, r.column_name, r.column_name, pat, 'eski sistem', 'gi', r.column_name, pat);
  END LOOP;
END $$;
