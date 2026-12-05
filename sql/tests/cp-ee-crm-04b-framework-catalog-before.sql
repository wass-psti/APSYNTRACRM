DO $old$
DECLARE saved jsonb;
BEGIN
 UPDATE pg_temp.employee_evaluation_settings SET active_period='VERSION-TEST';
 saved:=pg_temp.employee_evaluation_save_v3(jsonb_build_object('employeeId','33333333-3333-4333-8333-333333333333','evaluatorId','22222222-2222-4222-8222-222222222222','period','VERSION-TEST','frameworkKey','staff-v3','criteriaVersion','v3-source-catalog-2','status','Draft','ratings','{}'::jsonb));
 CREATE TEMP TABLE ee04b2_old_draft AS SELECT saved AS row;
END;
$old$;
