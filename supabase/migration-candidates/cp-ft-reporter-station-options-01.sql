-- CP-FT-REPORTER-STATION-01: candidate only. Register after qualification.
-- Expose the minimum needed for ticket entry to existing client reporters.
-- Station Manager, its permissions, and ticket RLS remain unchanged.
CREATE OR REPLACE FUNCTION private.fueltrans_ticket_station_options_v1(p_workspace_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_client text;
BEGIN
 IF auth.uid() IS NULL OR p_workspace_id IS NULL
    OR private.fueltrans_crm_access(p_workspace_id,'edit') IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'FuelTrans ticket access is unavailable' USING ERRCODE='42501';
 END IF;
 -- Uses the same active client membership as the existing ticket INSERT policy.
 v_client := private.fueltrans_current_client(p_workspace_id);
 IF v_client IS NULL OR v_client NOT IN ('UNIOIL','ARAMCO','REPHIL','PETRON') THEN
  RAISE EXCEPTION 'An active FuelTrans client role is required' USING ERRCODE='42501';
 END IF;
 RETURN pg_catalog.jsonb_build_object(
  'contract','fueltrans-ticket-stations-v1','workspaceId',p_workspace_id,'clientCode',v_client,
  'stations',COALESCE((
   SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('siteId',s.site_id,'name',s.name)
     ORDER BY upper(s.site_id),s.site_id)
   FROM private.fueltrans_stations s
   WHERE s.workspace_id=p_workspace_id AND s.network=v_client
  ),'[]'::jsonb)
 );
END;
$function$;

CREATE OR REPLACE FUNCTION public.fueltrans_ticket_station_options_v1(p_workspace_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO ''
AS $function$
 SELECT private.fueltrans_ticket_station_options_v1(p_workspace_id);
$function$;
REVOKE ALL ON FUNCTION private.fueltrans_ticket_station_options_v1(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.fueltrans_ticket_station_options_v1(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.fueltrans_ticket_station_options_v1(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fueltrans_ticket_station_options_v1(uuid) TO authenticated;
