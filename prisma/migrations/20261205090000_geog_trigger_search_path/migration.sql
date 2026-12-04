-- Pin the trigger's search_path so pg_dump/pg_restore (which empties search_path) can load rows.
ALTER FUNCTION public.mdp_sync_geog() SET search_path = public;
