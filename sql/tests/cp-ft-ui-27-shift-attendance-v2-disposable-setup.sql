-- CP-FT-UI-27 disposable setup (PostgreSQL 16, NOT production): v1 stand-ins plus Leave Manager tables.
-- psql -v ON_ERROR_STOP=1 -f this-file, then the v1 and v2 migrations, then the -acceptance file.
\ir cp-ft-shift-attendance-47-disposable-setup.sql
CREATE TABLE private.tt_lrm_types(id text PRIMARY KEY, name text NOT NULL);
INSERT INTO private.tt_lrm_types VALUES ('vacation','Vacation Leave'),('sick','Sick Leave');
CREATE TABLE private.tt_lrm_requests(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid, employee_id uuid,
 type_id text REFERENCES private.tt_lrm_types(id), start_date date, end_date date, status text, reason text DEFAULT 'private reason');
