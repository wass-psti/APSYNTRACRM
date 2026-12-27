-- CP-TT-AUTO-CLOCKOUT-ACCOUNT-ALLOWLIST-01
-- Synthetic identities and scheduler metadata for disposable PostgreSQL 17 only.
\set ON_ERROR_STOP on
CREATE TABLE IF NOT EXISTS auth.users(
 id uuid PRIMARY KEY,
 email text NOT NULL UNIQUE
);
INSERT INTO auth.users(id,email)
VALUES
 ('21000000-0000-4000-8000-000000000001','lmsenagan@watchdogautomation.com.ph'),
 ('21000000-0000-4000-8000-000000000002','asenagan@watchdogautomation.com.ph'),
 ('21000000-0000-4000-8000-000000000003','mvasquez@watchdogautomation.com.ph'),
 ('21000000-0000-4000-8000-000000000004','auto-d@example.test'),
 ('21000000-0000-4000-8000-000000000005','auto-e@example.test'),
 ('21000000-0000-4000-8000-000000000006','auto-f@example.test'),
 ('21000000-0000-4000-8000-000000000007','auto-g@example.test')
ON CONFLICT(id) DO UPDATE SET email=EXCLUDED.email;

INSERT INTO private.tt_auto_clockout_sessions(
 workspace_id,board_id,record_id,employee_id,clock_in_at,threshold_at,status,last_error
)
SELECT '10000000-0000-4000-8000-000000000001',
 '46bf4ee7-368a-4c35-842c-8593ea1f6ac3',
 ('23000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
 ('21000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
 clock_timestamp()-interval '1 hour',
 clock_timestamp()+interval '8 hours',
 'MONITORING',NULL
FROM generate_series(1,7) n;

INSERT INTO private.tt_auto_clockout_sessions(
 workspace_id,board_id,record_id,employee_id,clock_in_at,threshold_at,status,last_error
) VALUES
 ('10000000-0000-4000-8000-000000000001','46bf4ee7-368a-4c35-842c-8593ea1f6ac3',
  '23000000-0000-4000-8000-000000000008','21000000-0000-4000-8000-000000000004',
  clock_timestamp()-interval '2 hours',clock_timestamp()+interval '7 hours','COMPLETED','preserve-completed'),
 ('10000000-0000-4000-8000-000000000001','46bf4ee7-368a-4c35-842c-8593ea1f6ac3',
  '23000000-0000-4000-8000-000000000009','21000000-0000-4000-8000-000000000004',
  clock_timestamp()-interval '2 hours',clock_timestamp()+interval '7 hours','CANCELLED','preserve-cancelled');

\echo 'CP-TT-AUTO-CLOCKOUT-ALLOWLIST synthetic scheduler rows seeded'
