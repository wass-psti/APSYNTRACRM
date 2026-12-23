-- Runs after the original 18 versioned persistence checks in disposable pg_temp.
CREATE TEMP TABLE ee04b_original AS SELECT * FROM pg_temp.employee_evaluation_evaluations;
CREATE TEMP TABLE ee04b_original_activity AS SELECT * FROM pg_temp.employee_evaluation_activity;
