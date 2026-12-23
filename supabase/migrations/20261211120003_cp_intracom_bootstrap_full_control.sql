-- CP-INTRACOM-BOOTSTRAP-01:
-- Registered Bootstrap Administrators retain full IntraCom access across
-- every active department, including HR, without changing other users' grants.
-- New departments are covered automatically by the directory-based check.

BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';

CREATE OR REPLACE FUNCTION intracom.can_read(w uuid, u uuid, d text)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM intracom.directory_departments x
    WHERE x.workspace_id=w AND x.id=d AND x.id<>'OJT_PENDING'
  )
  AND (
    (u=auth.uid() AND public.apsyntra_role_is_bootstrap())
    OR d<>'HR'
    OR EXISTS (
      SELECT 1
      FROM intracom.department_grant g
      JOIN intracom.directory_people p
        ON p.workspace_id=g.workspace_id AND p.id=g.user_id
      WHERE g.workspace_id=w AND g.user_id=u
        AND g.department_id='HR'
        AND p.department_id IN ('HR','IT')
    )
  )
$function$;

CREATE OR REPLACE FUNCTION intracom.can_post(w uuid, u uuid, d text)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
  SELECT intracom.can_read(w,u,d)
    AND (
      (u=auth.uid() AND public.apsyntra_role_is_bootstrap())
      OR EXISTS (
        SELECT 1
        FROM intracom.department_grant g
        WHERE g.workspace_id=w AND g.user_id=u
          AND g.department_id=d AND g.can_post
      )
    )
$function$;

CREATE OR REPLACE FUNCTION intracom.can_moderate(w uuid, u uuid, d text)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
  SELECT intracom.can_read(w,u,d)
    AND (
      (u=auth.uid() AND public.apsyntra_role_is_bootstrap())
      OR EXISTS (
        SELECT 1
        FROM intracom.department_grant g
        WHERE g.workspace_id=w AND g.user_id=u
          AND g.department_id=d AND g.can_moderate
      )
      OR (
        d<>'HR'
        AND EXISTS (
          SELECT 1
          FROM intracom.group_grant g
          WHERE g.workspace_id=w AND g.user_id=u AND g.can_moderate
        )
      )
    )
$function$;

CREATE OR REPLACE FUNCTION intracom.can_report(w uuid, u uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
  SELECT (u=auth.uid() AND public.apsyntra_role_is_bootstrap())
    OR EXISTS (
      SELECT 1
      FROM intracom.group_grant g
      WHERE g.workspace_id=w AND g.user_id=u AND g.can_report
    )
$function$;

DO $assert$
DECLARE
  v_user record;
  v_department record;
  v_users integer := 0;
  v_departments integer;
BEGIN
  SELECT count(*) INTO v_departments
  FROM intracom.directory_departments
  WHERE workspace_id='00000000-0000-4000-8000-000000000001'::uuid
    AND id<>'OJT_PENDING';

  IF v_departments<1 THEN
    RAISE EXCEPTION 'IntraCom department directory is empty';
  END IF;

  FOR v_user IN
    SELECT p.id,p.email
    FROM public.profiles p
    JOIN public.apsyntra_role_bootstrap_identities b ON b.user_id=p.id
    WHERE lower(p.email) IN (
      'asenagan@watchdogautomation.com.ph',
      'lmsenagan@watchdogautomation.com.ph'
    )
    ORDER BY p.email
  LOOP
    v_users:=v_users+1;
    PERFORM set_config('request.jwt.claim.sub',v_user.id::text,true);

    IF NOT public.apsyntra_role_is_bootstrap() THEN
      RAISE EXCEPTION 'Bootstrap identity assertion failed for %',v_user.email;
    END IF;

    FOR v_department IN
      SELECT id
      FROM intracom.directory_departments
      WHERE workspace_id='00000000-0000-4000-8000-000000000001'::uuid
        AND id<>'OJT_PENDING'
    LOOP
      IF NOT intracom.can_read(
        '00000000-0000-4000-8000-000000000001'::uuid,v_user.id,v_department.id
      ) OR NOT intracom.can_post(
        '00000000-0000-4000-8000-000000000001'::uuid,v_user.id,v_department.id
      ) OR NOT intracom.can_moderate(
        '00000000-0000-4000-8000-000000000001'::uuid,v_user.id,v_department.id
      ) THEN
        RAISE EXCEPTION 'IntraCom full access assertion failed for % in %',
          v_user.email,v_department.id;
      END IF;
    END LOOP;

    IF NOT intracom.can_report(
      '00000000-0000-4000-8000-000000000001'::uuid,v_user.id
    ) THEN
      RAISE EXCEPTION 'IntraCom reporting assertion failed for %',v_user.email;
    END IF;
  END LOOP;

  IF v_users<>2 THEN
    RAISE EXCEPTION 'Expected exactly two registered bootstrap administrators; found %',v_users;
  END IF;
END;
$assert$;

NOTIFY pgrst, 'reload schema';
COMMIT;
