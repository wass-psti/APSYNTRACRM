import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const container = "cp-tt-allowlisted-gps-pg17-" + process.pid;
const fixturePath = join(
  root,
  "supabase/tests/cp-tt-allowlisted-foreground-gps-acceptance.sql",
);
const migrationPath = join(
  root,
  "supabase/migrations/20261228011800_cp_tt_allowlisted_foreground_gps_clockout.sql",
);
const assertionsPath = join(
  root,
  "supabase/tests/cp-tt-allowlisted-foreground-gps-assertions.sql",
);

function run(command, args, label, input) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    input,
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error || result.status !== 0) {
    throw new Error(
      label +
        " failed (exit " +
        result.status +
        "):\n" +
        (result.stderr || result.stdout || result.error?.message || "unknown error"),
    );
  }
  return result.stdout.trim();
}

function psql(sql, label) {
  return run(
    "docker",
    [
      "exec",
      "-i",
      container,
      "psql",
      "-X",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-At",
    ],
    label,
    sql,
  );
}

let started = false;
try {
  run(
    "docker",
    [
      "run",
      "--detach",
      "--name",
      container,
      "--env",
      "POSTGRES_PASSWORD=disposable-only",
      "postgres:17.11",
    ],
    "Start disposable PostgreSQL 17",
  );
  started = true;

  let ready = false;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const result = spawnSync(
      "docker",
      ["exec", container, "pg_isready", "-U", "postgres", "-d", "postgres"],
      { cwd: root, encoding: "utf8" },
    );
    if (result.status === 0) {
      ready = true;
      break;
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 1000));
  }
  if (!ready) throw new Error("Disposable PostgreSQL 17 did not become ready");

  psql(readFileSync(fixturePath, "utf8"), "Create disposable TimeTracker baseline");
  psql(readFileSync(migrationPath, "utf8"), "Apply foreground GPS migration");
  const result = psql(
    readFileSync(assertionsPath, "utf8"),
    "Verify allowlist, deferred GPS, OT and historical invariants",
  );
  if (!result.includes("PASS: three-account allowlist")) {
    throw new Error("Disposable PostgreSQL acceptance did not emit its PASS marker");
  }
  process.stdout.write(result + "\n");
} finally {
  if (started) {
    const cleanup = spawnSync("docker", ["rm", "--force", container], {
      cwd: root,
      encoding: "utf8",
    });
    if (cleanup.status !== 0) {
      process.stderr.write(
        "Warning: disposable PostgreSQL cleanup reported: " +
          (cleanup.stderr || cleanup.stdout) +
          "\n",
      );
    }
  }
}
