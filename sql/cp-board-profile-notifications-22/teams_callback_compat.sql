-- Accept the documented current Workflows path and generated regional shard/443/trailing slash URL variants.
BEGIN;
CREATE OR REPLACE FUNCTION private.apsyntra_board_channel_url_v1(p_provider text,p_url text) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT coalesce(length(p_url) BETWEEN 30 AND 2048 AND
 CASE WHEN p_provider='slack' THEN p_url ~ '^https://hooks[.]slack[.]com/services/[A-Z0-9]+/[A-Z0-9]+/[A-Za-z0-9_-]+$'
 WHEN p_provider='teams' THEN
  p_url ~ '^https://[a-z0-9-]+([.][a-z0-9]{1,8})?[.]environment[.]api[.]powerplatform[.]com(:443)?/powerautomate/automations/direct(/cu/[0-9]+)?/workflows/[a-f0-9]{32}/triggers/manual/paths/invoke/?[?][A-Za-z0-9_%=&./-]+$'
  AND (SELECT count(*)=4 AND count(DISTINCT split_part(part,'=',1))=4
    AND bool_and(part ~ '^(api-version=1|sp=%2[Ff]triggers%2[Ff]manual%2[Ff]run|sv=1[.]0|sig=[A-Za-z0-9_-]+)$')
    FROM unnest(string_to_array(split_part(p_url,'?',2),'&')) part)
 ELSE false END,false)
$$;
REVOKE ALL ON FUNCTION private.apsyntra_board_channel_url_v1(text,text) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
