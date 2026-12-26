-- Extend the existing signed count projection with the latest root-update timestamp.
-- One aggregate pass, same indexed scope, privileges, bounds and access predicates.
DO $guard$
DECLARE routine regprocedure := 'public.wm_board_item_update_counts_v1(uuid,uuid[])'::regprocedure;
 definition text := pg_catalog.pg_get_functiondef(routine);
BEGIN
 IF pg_catalog.md5(definition) <> 'fb205326d81bd8c220a10c84ba8c30a0' THEN
  RAISE EXCEPTION 'Board update count projection drifted; reconcile before activation';
 END IF;
 definition := pg_catalog.replace(definition,
   'jsonb_build_object(''itemId'',i.id,''count'',c.total::text)',
   'jsonb_build_object(''itemId'',i.id,''count'',c.total::text,''latestCreatedAt'',c.latest)');
 definition := pg_catalog.replace(definition,
   'SELECT count(*) AS total FROM public.work_board_item_updates u',
   'SELECT count(*) AS total,max(u.created_at) AS latest FROM public.work_board_item_updates u');
 IF pg_catalog.strpos(definition,'c.latest')=0 OR pg_catalog.strpos(definition,'max(u.created_at) AS latest')=0 THEN
  RAISE EXCEPTION 'Unexpected count projection';
 END IF;
 EXECUTE definition;
END
$guard$;
