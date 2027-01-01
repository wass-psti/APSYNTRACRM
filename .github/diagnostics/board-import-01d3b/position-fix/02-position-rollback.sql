-- Diagnostic-only exact reversibility check; do not reintroduce position bug in normal recovery.
-- CP-BOARD-MATCH-POSITION-01: exact current guarded v2 position correction, disposable candidate only.
BEGIN;
SET LOCAL lock_timeout='1500ms';
SET LOCAL statement_timeout='30s';
DO $patch$
DECLARE orig text[]; expected text[]; fn regprocedure:='public.wm_import_board_wizard_extended_atomic(uuid,timestamptz,jsonb)'::regprocedure;
 src text; acl aclitem[]; cfg text[]; owner oid; sec boolean; vol "char"; old_body text;
 old_text text:=$old$    else
      -- A board-wide update can create unmatched rows. Initialize lazily only
      -- on its first insertion; all-matched updates keep their original reads.
      IF position_new IS NULL THEN
        SELECT coalesce(max(position),-1)+1 INTO position_new
          FROM public.work_board_items
          WHERE board_id=p_board_id AND group_id=target_group AND archived_at IS NULL;
      END IF;
      insert into public.work_board_items(board_id,group_id,title,position,created_by,updated_by)
      values(p_board_id,target_group,item_name,position_new,actor,actor)
      returning id into v_import_item_id;$old$;
 new_text text:=$new$    else
      insert into public.work_board_items(board_id,group_id,title,position,created_by,updated_by)
      values(p_board_id,target_group,item_name,position_new,actor,actor)
      returning id into v_import_item_id;$new$;
BEGIN
 SELECT array_agg(md5(p.prosrc) ORDER BY x.ord) INTO orig
 FROM unnest(ARRAY['public.wm_import_board_wizard_atomic(uuid,timestamptz,jsonb)'::regprocedure,fn]) WITH ORDINALITY x(oid,ord)
 JOIN pg_proc p ON p.oid=x.oid;
 IF orig=ARRAY['bf41271e7874c5e0e4b4e3d5366c45ee','f9341dac934b53d09b45576ac3bee54a'] THEN expected:=ARRAY['bf41271e7874c5e0e4b4e3d5366c45ee','4257a3738814ea5dd824dde13765224d'];
 ELSIF orig=ARRAY['ef1ad2ff47b9fd7ec115825188942630','0070bbb243cf5ea9a4cdeaac098bd544'] THEN expected:=ARRAY['ef1ad2ff47b9fd7ec115825188942630','74504262bb1f76e70a285730e27895ce'];
 ELSIF orig=ARRAY['a329831abda92f8ac1974ea433f25088','ea03c64737bf6f3d57c6d9513c724e3b'] THEN expected:=ARRAY['a329831abda92f8ac1974ea433f25088','026470df0d505369b5075210c5d28ac1'];
 ELSIF orig=ARRAY['1b2b0598847fe518cdd284ed892bdc41','0820a9b59cd8437ac2329ddf2edc11e0'] THEN expected:=ARRAY['1b2b0598847fe518cdd284ed892bdc41','a9b588308537d0974d04291c9b203268'];
 ELSE RAISE EXCEPTION 'Exact position writer pair changed; reconcile source before apply'; END IF;
 SELECT pg_get_functiondef(oid),proacl,proconfig,proowner,prosecdef,provolatile,md5(prosrc)
 INTO src,acl,cfg,owner,sec,vol,old_body FROM pg_proc WHERE oid=fn;
 IF old_body<>orig[2] OR (length(src)-length(replace(src,old_text,'')))/length(old_text)<>1 THEN RAISE EXCEPTION 'Exact position insertion anchor missing'; END IF;
 EXECUTE replace(src,old_text,new_text);
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=fn AND md5(prosrc)=expected[2] AND proacl IS NOT DISTINCT FROM acl AND proconfig IS NOT DISTINCT FROM cfg AND proowner=owner AND prosecdef=sec AND provolatile=vol) THEN RAISE EXCEPTION 'Position writer postcondition or permission drift'; END IF;
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid='public.wm_import_board_wizard_atomic(uuid,timestamptz,jsonb)'::regprocedure) IS DISTINCT FROM expected[1] THEN RAISE EXCEPTION 'Unrelated v1 writer changed'; END IF;
END $patch$;
COMMIT;
