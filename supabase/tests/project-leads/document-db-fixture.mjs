// Disposable fixture only. This adapter never accepts an external request or production credentials.
import { spawn } from "node:child_process";
export const workspace = "00000000-0000-4000-8000-000000000001";
export const clientA = "50000000-0000-4000-8000-000000000001";
export const clientB = "50000000-0000-4000-8000-000000000002";
export const crmUser = index => "30000000-0000-4000-8000-" + String(index).padStart(12, "0");
export const projectUser = index => "20000000-0000-4000-8000-" + String(index).padStart(12, "0");

export function literal(value) {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number" && Number.isSafeInteger(value)) return String(value);
  if (typeof value !== "string" || value.includes("\0")) throw new Error("Invalid fixture argument");
  return "'" + value.replaceAll("'", "''") + "'";
}

export function sql(statement) {
  if (process.env.CI !== "true" || !/^[a-f0-9]{12,64}$/.test(process.env.CONTAINER || "")) {
    throw new Error("Disposable CI database is required");
  }
  return new Promise((resolve, reject) => {
    const child = spawn("docker", ["exec", "-i", process.env.CONTAINER, "psql", "-X", "-qAt", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose"], { stdio: ["pipe", "pipe", "pipe"] });
    let out = "", err = "";
    child.stdout.setEncoding("utf8").on("data", value => { out += value; });
    child.stderr.setEncoding("utf8").on("data", value => { err += value; });
    child.on("error", reject);
    child.stdin.on("error", reject);
    child.on("close", code => {
      if (code === 0) return resolve(out.trim());
      const error = new Error(err.trim() || "Fixture SQL failed");
      error.sqlstate = err.match(/ERROR:\s+([A-Z0-9]{5}):/)?.[1];
      // A failed statement with an explicit server SQLSTATE in this transaction was rolled back.
      error.definitelyRolledBack = code === 3 && Boolean(error.sqlstate);
      reject(error);
    });
    child.stdin.end(statement);
  });
}

export function fixtureDatabase(index = 1, session = "active", currentWorkspace = workspace) {
  async function call(name, args) {
    const statement = [
      "BEGIN;",
      "SET LOCAL standard_conforming_strings=on;",
      "SET LOCAL fixture.uid=" + literal(crmUser(index)) + ";",
      "SET LOCAL fixture.session=" + literal(session) + ";",
      "SET LOCAL fixture.workspace=" + literal(currentWorkspace) + ";",
      "SELECT project_leads." + name + "(" + [workspace, ...args].map(literal).join(",") + ");",
      "COMMIT;"
    ].join("\n");
    return JSON.parse(await sql(statement));
  }
  return {
    scope: (owner, writing) => call("client_document_context", [owner, writing]),
    search: (owner, query, limit, cursor) => call("search_client_documents", [owner, query, limit, cursor?.fileVersion, cursor?.createdAt, cursor?.id]),
    commit: p => call("commit_client_document", [p.owner, p.category, p.expectedVersion, p.filename, p.mimeType, p.sizeBytes, p.checksum, p.storageKey, p.extracted]),
    object: (owner, attachment, preview) => call("client_document_object", [owner, attachment, preview])
  };
}
