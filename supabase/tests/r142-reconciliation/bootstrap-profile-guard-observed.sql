CREATE OR REPLACE FUNCTION private.apsyntra_bootstrap_profile_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_user_id := OLD.id;
    IF EXISTS (
      SELECT 1 FROM public.apsyntra_role_bootstrap_identities b
      WHERE b.user_id = v_user_id
    ) THEN
      RAISE EXCEPTION 'Bootstrap Administrator profile cannot be deleted'
        USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE'
     AND EXISTS (
       SELECT 1 FROM public.apsyntra_role_bootstrap_identities b
       WHERE b.user_id = OLD.id
     ) THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.platform_role IS DISTINCT FROM 'admin_general_manager'
       OR NEW.status IS DISTINCT FROM 'active' THEN
      RAISE EXCEPTION 'Bootstrap Administrator platform role and active status are protected'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;
