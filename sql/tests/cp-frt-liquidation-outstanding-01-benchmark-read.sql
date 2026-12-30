-- Single-session disposable measurement; DDL, role setup, digest and output
-- are outside the measured signed register call.
CREATE FUNCTION pg_temp.frt_outstanding_measure(p_variant text,p_round integer,p_path text,p_page integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER AS $fn$
DECLARE started timestamptz; elapsed double precision; receipt jsonb; stripped jsonb; n integer;
BEGIN
 started:=clock_timestamp();
 receipt:=public.frt_register_page('00000000-0000-4000-8000-000000000001','WASS','QA benchmark outstanding',p_page);
 elapsed:=extract(epoch FROM (clock_timestamp()-started))*1000;
 SELECT count(*) FILTER(WHERE value->'liquidation_outstanding'='true'::jsonb),
  coalesce(jsonb_agg(value-'liquidation_outstanding' ORDER BY ordinality),'[]'::jsonb)
 INTO n,stripped FROM jsonb_array_elements(receipt->'rows') WITH ORDINALITY;
 RETURN jsonb_build_object('variant',p_variant,'round',p_round,'path',p_path,'page',p_page,
  'ms',elapsed,'rows',jsonb_array_length(receipt->'rows'),'matching',receipt->'matching','outstanding',n,
  'digest',md5(jsonb_set(receipt,'{rows}',stripped)::text));
END $fn$;
GRANT EXECUTE ON FUNCTION pg_temp.frt_outstanding_measure(text,integer,text,integer) TO authenticated;
SET ROLE authenticated;
SET request.jwt.claim.sub='00000000-0000-4000-8000-000000000051';
SELECT pg_temp.frt_outstanding_measure(:'variant',:round,'Finance',p)
FROM unnest(ARRAY[1,100,2000]) p;
SET request.jwt.claim.sub='00000000-0000-4000-8000-000000000052';
SELECT pg_temp.frt_outstanding_measure(:'variant',:round,'Requestor',p)
FROM unnest(ARRAY[1,100,2000]) p;
RESET ROLE;
