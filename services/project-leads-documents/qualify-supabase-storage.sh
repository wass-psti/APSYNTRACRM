#!/usr/bin/env bash
# Isolated Supabase Storage S3 compatibility qualification. No linked project.
set -euo pipefail
test "${CI:-}" = true
test "${S3_ENDPOINT:-}" = http://127.0.0.1:9000
test "${S3_BUCKET:-}" = plpde-ci-photos
test -n "${CONTAINER:-}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
WORK="$(mktemp -d)"
chmod 700 "$WORK"
PROJECT="pl-doc-s3-prefix-$GITHUB_RUN_ID"
cli(){ npx --yes supabase@2.121.0 --workdir "$WORK" "$@"; }
cleanup(){ cli stop --project-id "$PROJECT" --no-backup >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT
mkdir -p "$WORK/supabase/migrations"
cat > "$WORK/supabase/config.toml" <<CONF
project_id = "$PROJECT"
[db]
major_version = 17
port = 56322
shadow_port = 56320
[api]
port = 56321
[studio]
port = 56323
[inbucket]
port = 56324
[db.pooler]
port = 56329
[analytics]
port = 56327
vector_port = 56328
[edge_runtime]
inspector_port = 58083
[db.seed]
enabled = false
[storage]
enabled = true
[storage.s3_protocol]
enabled = true
CONF
cli start > "$WORK/start.log" 2>&1 || { tail -n 25 "$WORK/start.log" | sed -E 's#(postgres(ql)?://)[^ ]+#\1[redacted]#g'; exit 1; }
cli status -o env > "$WORK/status.env"
# Only parse the four known local S3 values; never eval CLI output.
node --input-type=module - "$WORK/status.env" "$WORK/local-s3.env" <<'JS'
import {readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
const raw=readFileSync(process.argv[2],"utf8");
const read=name=>{
 const match=raw.match(new RegExp("^"+name+'="([^"\\r\\n]+)"$',"m"));
 assert.ok(match,"Missing disposable S3 setting "+name);
 return match[1];
};
const endpoint=read("STORAGE_S3_URL"),url=new URL(endpoint);
assert.ok(["127.0.0.1","localhost"].includes(url.hostname));
assert.equal(url.port,"56321");
assert.match(url.pathname,/^\/storage\/v1\/s3\/?$/);
const values={S3_ENDPOINT:endpoint,S3_PUBLIC_ENDPOINT:endpoint,S3_ACCESS_KEY_ID:read("S3_PROTOCOL_ACCESS_KEY_ID"),S3_SECRET_ACCESS_KEY:read("S3_PROTOCOL_ACCESS_KEY_SECRET"),S3_REGION:read("S3_PROTOCOL_REGION")};
for(const value of Object.values(values))assert.match(value,/^[A-Za-z0-9:/._-]+$/);
writeFileSync(process.argv[3],Object.entries(values).map(([k,v])=>"export "+k+"="+v).join("\n")+"\n",{mode:0o600});
JS
source "$WORK/local-s3.env"
# The fixture creates only a private disposable bucket.
curl -fsS --aws-sigv4 "aws:amz:$S3_REGION:s3" --user "$S3_ACCESS_KEY_ID:$S3_SECRET_ACCESS_KEY" -X PUT "${S3_ENDPOINT%/}/$S3_BUCKET" >/dev/null
node --experimental-strip-types --test "$ROOT/supabase/tests/project-leads/document-lifecycle.test.mjs"
echo DOCUMENT_SUPABASE_PREFIX_LIFECYCLE_PASS
