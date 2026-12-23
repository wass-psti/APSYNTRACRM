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
// Intern OT without a log (20261203170000, intern section only) and intern
// OT edit/delete (20261203180000).
{
 const sql = migration('20261203170000_cp_tt_ot_interns_hr_notifications');
 const start = sql.indexOf('ALTER TABLE private.tt_ojt_duration_requests ADD COLUMN');
 const stop = sql.lastIndexOf('-- ----', sql.indexOf('-- HR can file administrative employee OT'));
 if (start < 0 || stop < start) throw Error('Missing intern OT section in 20261203170000');
 statements.push("DO $r$BEGIN CREATE ROLE service_role NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END$r$;",
  'BEGIN;', sql.slice(start, stop), 'COMMIT;',
  migration('20261203180000_cp_tt_ojt_ot_edit_delete'),
  read('sql/tests/ojt-ot-edit-delete.sql'));
}
// Apply the actual new migrations rather than silently excluding them from the
// historical replay. Extract only the two production helpers this isolated
// fixture lacks; the fixture does not install the regular employee subsystem.
for (const [file,start,end] of [
 ['20261203130000_cp_tt_ot_no_cutoff_attendance_sync','CREATE FUNCTION private.tt_attendance_instant_for_credit','$f$;'],
 ['20261210080000_cp_tt_shift_ot_pay_policy','CREATE OR REPLACE FUNCTION private.tt_ot_paid_minutes','$f$;']
]) {
 const sql=migration(file),offset=sql.indexOf(start),stop=sql.indexOf(end,offset);
 if(offset<0||stop<offset)throw Error('Missing production policy in '+file);
 statements.push(sql.slice(offset,stop+end.length));
}
statements.push(
 migration('20261215083000_cp_tt_unified_ojt_policy_01_foundation'),
 migration('20261215084000_cp_tt_unified_ojt_scheduler_lifecycle'),
 migration('20261215085000_cp_tt_unified_ojt_signed_active_policy'),
 migration('20261215090000_cp_tt_unified_ojt_persistent_credit'),
 read('sql/tests/ojt-persistent-policy-credit.sql'),
 migration('20261215100000_cp_tt_unified_ojt_admin_parity'),
 read('sql/tests/ojt-admin-policy-parity.sql'),
 migration('20261215110000_cp_tt_unified_ojt_hr_parity'),
 read('sql/tests/ojt-hr-policy-parity.sql'));
process.stdout.write(statements.join('\n'));
