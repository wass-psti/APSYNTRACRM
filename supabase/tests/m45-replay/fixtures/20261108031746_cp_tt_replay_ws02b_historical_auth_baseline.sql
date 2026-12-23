-- CP-TT-CRM-02A.8 disposable-only historical Auth baseline fixture.
-- Restores the exact November 5 WS02B preflight definitions immediately before
-- WS02B. Source: preserved November 8 pre-change pg_get_functiondef snapshot.
-- This fixture changes only three function bodies in the disposable database.
-- Existing Auth/profile triggers are asserted but never created, dropped, or altered.
BEGIN;

DO $historical_preflight$
BEGIN
  IF (SELECT count(*) FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
      JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE NOT t.tgisinternal AND (
        (n.nspname='auth' AND t.tgname IN ('on_auth_user_created','zz_on_auth_user_verification_sync'))
        OR (n.nspname='public' AND t.tgname='profiles_default_workspace_membership')
      )) <> 3
  THEN
    RAISE EXCEPTION 'Historical Auth fixture requires the three original trigger bindings';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE NOT t.tgisinternal AND (
      (n.nspname='auth' AND t.tgname IN ('on_auth_user_created','zz_on_auth_user_verification_sync'))
      OR (n.nspname='public' AND t.tgname='profiles_default_workspace_membership')
    ) AND t.tgenabled <> 'O'
  )
  THEN
    RAISE EXCEPTION 'Historical Auth fixture requires the original enabled trigger state';
  END IF;
END;
$historical_preflight$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE initial_role text := CASE WHEN lower(coalesce(new.email,''))='lmsenagan@watchdogautomation.com.ph'
 THEN 'admin_general_manager' ELSE 'employee' END;
BEGIN
 INSERT INTO public.profiles(id,email,display_name,platform_role,status)
 VALUES(new.id,lower(coalesce(new.email,'')),
 coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'),''),split_part(coalesce(new.email,''),'@',1)),
 initial_role,'active')
 ON CONFLICT(id) DO UPDATE SET email=excluded.email,platform_role=CASE
  WHEN lower(excluded.email)='lmsenagan@watchdogautomation.com.ph'
  THEN 'admin_general_manager' ELSE public.profiles.platform_role END;
 IF NOT EXISTS (SELECT 1 FROM private.frt_qa_auth_exemptions q
   WHERE q.email = lower(trim(new.email))
   AND q.workspace_id = '09815a5b-70bc-41df-960c-f7c661c477a1'::uuid) THEN
   PERFORM public.sync_module_roles(new.id,initial_role,NULL);
 END IF;
 RETURN new;
END;
$function$;

CREATE OR REPLACE FUNCTION public.ensure_default_workspace_membership()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
 IF EXISTS (SELECT 1 FROM private.frt_qa_auth_exemptions q
  WHERE q.email = lower(trim(new.email))
  AND q.workspace_id = '09815a5b-70bc-41df-960c-f7c661c477a1'::uuid) THEN
   RETURN new;
 END IF;
 INSERT INTO public.workspace_members(workspace_id,user_id,active)
 VALUES('00000000-0000-4000-8000-000000000001',new.id,true)
 ON CONFLICT(workspace_id,user_id) DO UPDATE SET active=true;
 RETURN new;
END;
$function$;

CREATE OR REPLACE FUNCTION public.sync_profile_email_verification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  update public.profiles
  set email = lower(coalesce(new.email, email)),
      email_verified_at = new.email_confirmed_at,
      updated_at = now()
  where id = new.id;
  return new;
end;
$function$;

DO $historical_postflight$
BEGIN
  IF md5(pg_get_functiondef('public.handle_new_user()'::regprocedure)) <> '89efd34397c75bb0a823d19c2dbeed75'
     OR md5(pg_get_functiondef('public.ensure_default_workspace_membership()'::regprocedure)) <> 'a8b4fff0e5bd27acbb16e3aab3768a25'
     OR md5(pg_get_functiondef('public.sync_profile_email_verification()'::regprocedure)) <> '51a5b28aa039e72a1485726071d465fe'
  THEN
    RAISE EXCEPTION 'Recovered November 5 Auth function fingerprints do not match the WS02B preflight';
  END IF;

  IF (SELECT count(*) FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
      JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE NOT t.tgisinternal AND (
        (n.nspname='auth' AND t.tgname IN ('on_auth_user_created','zz_on_auth_user_verification_sync'))
        OR (n.nspname='public' AND t.tgname='profiles_default_workspace_membership')
      )) <> 3
  THEN
    RAISE EXCEPTION 'Historical Auth trigger bindings changed unexpectedly';
  END IF;
END;
$historical_postflight$;

COMMIT;
