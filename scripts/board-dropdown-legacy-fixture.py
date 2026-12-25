"""Extract the actual checked-in writer/validator/guard functions for isolated CI."""
from pathlib import Path
import re

root = Path('supabase/migrations')
def emit(file, name):
    source = (root / file).read_text()
    pattern = rf'(?is)create (?:or replace )?function\s+{re.escape(name)}\s*\(.*?\bas\s+(\$[\w]*\$)'
    match = re.search(pattern, source)
    if not match:
        raise RuntimeError(f'Absent fixture function: {name}')
    end = source.index(match.group(1) + ';', match.end()) + len(match.group(1)) + 1
    print(source[match.start():end])

config = '20261103024034_cp_board_config01_protected_columns_views_v2.sql'
emit(config, 'private.wm_board_config_session_active')
emit(config, 'public.wm_board_schema_mutate')
print((root / '20261223240000_board_allow_config_change_on_populated_columns.sql').read_text())
shape = '20261225090000_board_files_column.sql'
emit(shape, 'public.work_board_normalize_column_shape')
emit(shape, 'public.work_board_validate_column_type')
emit('20261223230000_board_column_validation_and_timeline_config.sql', 'public.work_board_normalize_column_config')
emit('20261223230500_board_column_validation_enforcement.sql', 'public.work_board_validate_column_value')
recovery = '20261216010000_cp_wm_r143d1_group_recovery.sql'
for name in ['hidden', 'board_has_recovery', 'assert_group_mutable', 'assert_item_mutable', 'child_guard', 'column_guard']:
    emit(recovery, f'private.wm_r143c_{name}_v1')
history = '20261224122306_cp_board_updates_10b1_capture.sql'
for name in ['scope', 'payload']:
    emit(history, f'private.wm_board_edit_history_{name}_v1')
emit(history, 'public.wm_set_board_cell')
emit(history, 'public.wm_set_board_cell_if_current')
