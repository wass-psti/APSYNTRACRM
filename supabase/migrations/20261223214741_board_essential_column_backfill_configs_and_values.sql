-- Revision 140: Essential board columns (Status, Text, Numbers, Date,
-- People, Dropdown) brought to Monday-parity behaviour.
-- Applied to the APSYNTRACRM project on 2026-12-23 (UTC).

-- Moves existing rows onto the new shapes. Boards holding recovered groups are
-- skipped: the R143C guard forbids column schema edits until that recovery is
-- resolved, and the normalizer runs on their next legitimate write anyway.

update public.work_board_columns c
set config = public.work_board_normalize_column_config(c.data_type, c.config)
where c.data_type in ('number','date','people','dropdown')
  and c.config is distinct from public.work_board_normalize_column_config(c.data_type, c.config)
  and not private.wm_r143c_board_has_recovery_v1(c.board_id);

-- Dropdown cells moved from a single option string to an array of option ids.
update public.work_board_item_values v
set value = (
  select coalesce(jsonb_agg(o->>'id'), jsonb_build_array(v.value#>>'{}'))
  from jsonb_array_elements(c.config->'options') o
  where o->>'id' = btrim(v.value#>>'{}')
     or lower(o->>'label') = lower(btrim(v.value#>>'{}'))
)
from public.work_board_columns c
where c.id = v.column_id
  and c.data_type = 'dropdown'
  and jsonb_typeof(v.value) = 'string';

-- People cells likewise become arrays of member ids.
update public.work_board_item_values v
set value = jsonb_build_array(v.value#>>'{}')
from public.work_board_columns c
where c.id = v.column_id
  and c.data_type = 'people'
  and jsonb_typeof(v.value) = 'string'
  and btrim(v.value#>>'{}') <> '';
