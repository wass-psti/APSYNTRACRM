import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// CP-TT-SHIFT-CAP-KEEP-GPS-01
// A Clock Out pressed after the cap is recorded at the cap, but keeps the GPS
// the employee's device captured. Before this, the cap replaced it with a
// server "not_captured" marker, the Board projection refused the clock-out
// ("Clock-out GPS fix incomplete") and the session stayed open.
const read = (name) =>
  readFileSync(new URL("../../supabase/migrations/" + name, import.meta.url), "utf8");
const fix = read("20261229210000_cp_tt_shift_cap_keep_clockout_gps.sql");
const capMigration = read("20261227210100_cp_tt_shift_cap_enforcement.sql");

// The function body as CP-TT-SHIFT-CAP-01 installs it.
const capStart = capMigration.indexOf("CREATE OR REPLACE FUNCTION private.tt_clock_out_policy_cap(");
const capEnd = capMigration.indexOf("$function$;", capStart);
assert.ok(capStart > 0 && capEnd > capStart, "shift cap function found in its migration");
const capSource = capMigration.slice(capStart, capEnd);

// JS mirror of the migration's PostgreSQL pattern and replacement.
const pattern =
  /'geo',pg_catalog\.jsonb_build_object\('status','not_captured','source','server-auto-clockout',\s+'generatedAt',pg_catalog\.to_char\(p_pressed AT TIME ZONE 'UTC',v_fmt\)\)/g;
const sqlLiteral = (text) => text.replaceAll("''", "'");
const replacement = sqlLiteral(
  fix.slice(fix.indexOf("'''geo'',CASE WHEN") + 1, fix.indexOf(" END');") + 4),
);

test("the migration's pattern matches the installed cap exactly once, with LF or CRLF line endings", () => {
  for (const source of [capSource, capSource.replaceAll("\n", "\r\n")]) {
    assert.equal([...source.matchAll(pattern)].length, 1);
  }
  // The migration's own pattern text is the same expression as this mirror.
  assert.ok(
    fix.includes(
      "'''geo'',pg_catalog\\.jsonb_build_object\\(''status'',''not_captured'',''source'',''server-auto-clockout'',\\s+''generatedAt'',pg_catalog\\.to_char\\(p_pressed AT TIME ZONE ''UTC'',v_fmt\\)\\)'",
    ),
  );
});

test("the capped clock-out keeps the employee's captured GPS and falls back only without one", () => {
  const patched = capSource.replace(pattern, replacement);
  assert.match(patched, /CP-TT-SHIFT-CAP-KEEP-GPS-01/);
  assert.match(
    patched,
    /'geo',CASE WHEN pg_catalog\.jsonb_typeof\(p_closed#>'\{clockOut,geo\}'\)='object'[\s\S]*?AND p_closed#>>'\{clockOut,geo,status\}'='captured'[\s\S]*?AND p_closed#>>'\{clockOut,geo,accuracy\}' IS NOT NULL\s+THEN p_closed#>'\{clockOut,geo\}'\s+ELSE pg_catalog\.jsonb_build_object\('status','not_captured','source','server-auto-clockout',\s+'generatedAt',pg_catalog\.to_char\(p_pressed AT TIME ZONE 'UTC',v_fmt\)\) END\)/,
  );
  // Time still moves to the cap; the confirmation row is still written.
  assert.match(patched, /'timestamp',pg_catalog\.to_char\(v_cutoff AT TIME ZONE 'UTC',v_fmt\)/);
  assert.match(patched, /INSERT INTO private\.tt_clockout_confirmations/);
  // Parentheses still balance, so the clock-out object closes where it did.
  const count = (s, c) => s.split(c).length - 1;
  assert.equal(count(patched, "(") - count(patched, ")"), count(capSource, "(") - count(capSource, ")"));
});

test("the migration refuses anything but one exact match and is idempotent", () => {
  assert.match(fix, /regexp_split_to_array\(source,[\s\S]*?\)\)<>2 THEN\s+RAISE EXCEPTION 'Shift cap clock-out GPS expression did not match exactly once; no changes applied'/);
  assert.match(fix, /IF pg_catalog\.strpos\(source,'CP-TT-SHIFT-CAP-KEEP-GPS-01'\)>0 THEN[\s\S]*?RETURN;/);
  assert.match(fix, /RAISE EXCEPTION 'Shift cap rewrite validation failed; no changes applied'/);
  assert.match(fix, /^BEGIN;/m);
  assert.match(fix, /^COMMIT;/m);
});
