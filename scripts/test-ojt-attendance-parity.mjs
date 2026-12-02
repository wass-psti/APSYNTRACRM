// Builds the disposable OJT schema using the production migrations and policy bodies.
// Pipe stdout to psql -X -v ON_ERROR_STOP=1 against a fresh disposable database.
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const migration = name => read('supabase/migrations/' + name + '.sql');
const statements = [
 read('sql/tests/cp-tt-ojt-dropdown-disposable-setup.sql'),
 migration('20261123100000_cp_tt_ojt_shared_identities'),
 migration('20261123130000_cp_tt_ojt_employee_department_identity'),
 migration('20261123140000_cp_tt_ojt_dropdown_identity'),
 migration('20261123150000_cp_tt_ojt_admin_record_management'),
 migration('20261127160000_cp_tt_shared_read_visibility'),
];
for (const [file, start, end] of [
 ['20261103040953_cp_tt_gps01_atomic_attendance_board_projection','CREATE FUNCTION private.tt_attendance_credited_ms','$credit$;'],
 ['20261119200735_cp_tt_auto_clockout_01_conditional_session_expiration','CREATE OR REPLACE FUNCTION private.tt_auto_clockout_threshold','$function$;'],
 ['20261126120000_cp_tt_duration_overtime','CREATE FUNCTION private.tt_duration_ot_cutoff','$f$;']
]) {
 const sql = migration(file);
 const offset = sql.indexOf(start);
 const stop = sql.indexOf(end, offset);
 if (offset < 0 || stop < offset) throw Error('Missing production policy in ' + file);
 statements.push(sql.slice(offset, stop + end.length));
}
statements.push(read('sql/tests/ojt-parity-review-fixture.sql'),
 migration('20261202183000_cp_tt_ojt_attendance_parity'),
 read('sql/tests/ojt-attendance-parity.sql'));
process.stdout.write(statements.join('\n'));
