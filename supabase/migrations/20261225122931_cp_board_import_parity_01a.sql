-- CP-BOARD-IMPORT-PARITY-01A: opt-in board-wide matching on both existing
-- signed writers. Legacy callers and durable group-scoped imports retain
-- their current behavior. No new table, grant, role, or row changes.
-- Guard every replacement against the inspected function shape; never replace
-- a newer unrelated implementation wholesale.
DO $parity$
DECLARE
 target oid;
 definition text;
 item_variable text;
 changes jsonb;
 change jsonb;
 needle text;
 replacement text;
 expected_count integer;
 actual_count integer;
 writers integer:=0;
BEGIN
 FOR target IN
  SELECT p.oid FROM pg_catalog.pg_proc p
   JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public'
    AND p.proname IN ('wm_import_board_wizard_atomic','wm_import_board_wizard_extended_atomic')
    AND pg_catalog.pg_get_function_identity_arguments(p.oid)=
       'p_board_id uuid, p_expected_updated_at timestamp with time zone, p_payload jsonb'
  ORDER BY p.proname
 LOOP
  writers:=writers+1;
  definition:=pg_catalog.pg_get_functiondef(target);
  item_variable:=CASE WHEN target=pg_catalog.to_regprocedure(
   'public.wm_import_board_wizard_atomic(uuid,timestamptz,jsonb)') THEN 'item_id'
   ELSE 'v_import_item_id' END;
  changes:=jsonb_build_array(
   jsonb_build_object('old',$old$  match_policy jsonb;$old$,'new',$new$  match_policy jsonb;
  board_match boolean:=false;
  unchanged_value jsonb;
  unchanged_system_key text;
  unchanged_item_id uuid;$new$),
   jsonb_build_object('old',$old$  match_policy := p_payload->'matches';$old$,'new',$new$  match_policy := p_payload->'matches';
  if coalesce(match_policy->>'scope','group') not in ('group','board') then
    raise exception 'Unsupported import matching scope' using errcode='22023';
  end if;
  board_match := coalesce(match_policy->>'scope','group')='board';$new$),
   jsonb_build_object('old',$old$if gp->>'action'='create' and behavior='update' then$old$,'new',$new$if not board_match and gp->>'action'='create' and behavior='update' then$new$),
   jsonb_build_object('old',$old$if match_type not in ('text','email','url','dropdown','status') then$old$,'new',$new$if match_type not in ('text','email','url','dropdown','status')
         and not (board_match and match_type in ('number','phone')) then$new$),
   jsonb_build_object('old',$old$      if match_value is null or match_value='' then$old$,'new',$new$      if board_match and match_type='number' then
        if pg_catalog.jsonb_typeof(row_values->match_source) is distinct from 'number' then
          raise exception 'Numeric matching requires a numeric value' using errcode='22023';
        end if;
        match_value:=pg_catalog.trim_scale((row_values->>match_source)::numeric)::text;
      end if;
      if match_value is null or match_value='' then$new$),
   jsonb_build_object('old',$old$where i.board_id=p_board_id and i.group_id=target_group and i.archived_at is null$old$,'new',$new$where i.board_id=p_board_id and (board_match or i.group_id=target_group) and i.archived_at is null$new$,'count',3),
   jsonb_build_object('old',$old$and lower(btrim(coalesce(v.value#>>'{}','')))=match_value;$old$,'new',$new$and (case when board_match and match_type='number' then
              case when pg_catalog.jsonb_typeof(v.value)='number' then (v.value#>>'{}')::numeric=match_value::numeric else false end
            else lower(btrim(coalesce(v.value#>>'{}','')))=match_value end);$new$),
   jsonb_build_object('old',$old$      if (behavior='skip' and matches_found=1) or (behavior='update' and matches_found=0) then$old$,
    'new',format($new$      if board_match and (
        not (record_row ? 'expected_item_id') or
        (record_row->>'expected_item_id') is distinct from %1$s::text
      ) then
        raise exception 'Matching Item changed after preview; revalidate the import' using errcode='PT409';
      end if;
      if (behavior='skip' and matches_found=1) or (not board_match and behavior='update' and matches_found=0) then$new$,item_variable)),
   jsonb_build_object('old',$old$    if behavior='update' then$old$,'new',format($new$    if behavior='update' and (not board_match or %s is not null) then$new$,item_variable)),
   jsonb_build_object('old',$old$      if exists(select 1 from public.work_board_items
        where board_id=p_board_id and group_id=target_group and archived_at is null$old$,
    'new',format($new$      if board_match and record_row->>'expected_unchanged'='true' then
        unchanged_item_id:=%1$s;
        if not exists(select 1 from public.work_board_items i where i.id=unchanged_item_id and i.title=item_name) then
          raise exception 'Unchanged Item title differs from preview' using errcode='PT409';
        end if;
        for source_name in select jsonb_object_keys(row_values) loop
          source_column_id := (columns_by_source->>source_name)::uuid;
          select c.system_key into unchanged_system_key from public.work_board_columns c
           where c.id=source_column_id and c.board_id=p_board_id;
          mapped_value:=row_values->source_name;
          if pg_catalog.jsonb_typeof(mapped_value)='object' and mapped_value ? '__aps_extended_ref_v1' then
            mapped_value:=pg_catalog.to_jsonb(mapped_value->>'__aps_extended_ref_v1');
          end if;
          if unchanged_system_key='status' then
            select pg_catalog.to_jsonb(i.status) into unchanged_value from public.work_board_items i where i.id=unchanged_item_id;
          else
            select v.value into unchanged_value from public.work_board_item_values v
             where v.item_id=unchanged_item_id and v.column_id=source_column_id;
            if %2$s then
              select coalesce((select pg_catalog.to_jsonb(r.content) from public.work_board_import_extended_refs r
                       where r.board_id=p_board_id and r.item_id=unchanged_item_id and r.column_id=source_column_id),unchanged_value)
               into unchanged_value;
            end if;
          end if;
          if coalesce(unchanged_value,'null'::jsonb) is distinct from coalesce(mapped_value,'null'::jsonb) then
            raise exception 'Unchanged Item cell differs from preview' using errcode='PT409';
          end if;
        end loop;
        skipped_items:=skipped_items+1;
        continue;
      end if;
      if exists(select 1 from public.work_board_items
        where board_id=p_board_id and group_id=target_group and archived_at is null$new$,
     item_variable,CASE WHEN item_variable='v_import_item_id' THEN 'true' ELSE 'false' END)),
   jsonb_build_object('old',format($old$where board_id=p_board_id and group_id=target_group and archived_at is null
        and id<>%s and lower(btrim(title))=lower(btrim(item_name))) then$old$,item_variable),
    'new',format($new$where board_id=p_board_id and group_id=(select matched.group_id from public.work_board_items matched where matched.id=%1$s) and archived_at is null
        and id<>%1$s and lower(btrim(title))=lower(btrim(item_name))) then$new$,item_variable)),
   jsonb_build_object('old',$old$      if mapped_value is null or mapped_value='null'::jsonb then continue; end if;$old$,
    'new',$new$      -- Missing keys are blanks. Only explicit JSON null in the board-wide
      -- contract means clear, through the unchanged authoritative validator.
      if mapped_value is null or (not board_match and mapped_value='null'::jsonb) then continue; end if;
      if mapped_value='null'::jsonb then mapped_value:=NULL; end if;$new$)
  );
  FOR change IN SELECT value FROM jsonb_array_elements(changes) LOOP
   needle:=change->>'old';replacement:=change->>'new';
   expected_count:=coalesce((change->>'count')::int,1);
   actual_count:=(length(definition)-length(replace(definition,needle,'')))/length(needle);
   IF actual_count<>expected_count THEN
    RAISE EXCEPTION 'Import parity candidate: expected % occurrences, got % in % for %',
     expected_count,actual_count,target::regprocedure,left(needle,90);
   END IF;
   definition:=replace(definition,needle,replacement);
  END LOOP;
  EXECUTE definition;
 END LOOP;
 IF writers<>2 THEN RAISE EXCEPTION 'Both existing signed import writers must be present'; END IF;
END $parity$;
