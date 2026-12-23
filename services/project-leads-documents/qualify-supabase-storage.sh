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
PROJECT="pl-doc-s3-prefix-$GITHUB_RUN_ID-${GITHUB_RUN_ATTEMPT:-1}"
cli(){ npx --yes supabase@2.121.0 --workdir "$WORK" "$@"; }
cleanup(){ cli stop --project-id "$PROJECT" --no-backup >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT
mkdir -p "$WORK/supabase/migrations"
# Reserve distinct available loopback-independent TCP ports, then release them for the disposable CLI.
# Avoid fixed ports shared with other runner services; the endpoint check uses the selected API port.
PORTS=$(node --input-type=module <<'JS'
import {createServer} from "node:net";
const servers=[];
try {
 for(let i=0;i<8;i++){
  const server=createServer();
  await new Promise((resolve,reject)=>server.once("error",reject).listen(0,"0.0.0.0",resolve));
  servers.push(server);
 }
 console.log(servers.map(server=>server.address().port).join(" "));
} finally {
 await Promise.all(servers.map(server=>new Promise(resolve=>server.close(resolve))));
}
JS
)
read -r DB_PORT SHADOW_PORT API_PORT STUDIO_PORT MAIL_PORT POOLER_PORT ANALYTICS_PORT VECTOR_PORT <<< "$PORTS"
for port in $PORTS; do [[ "$port" =~ ^[0-9]+$ ]]; done
# The edge inspector also uses a host port; allocate independently from the same OS pool.
INSPECTOR_PORT=$(node --input-type=module -e 'import {createServer} from "node:net";const s=createServer();s.listen(0,"0.0.0.0",()=>{console.log(s.address().port);s.close()})')
cat > "$WORK/supabase/config.toml" <<CONF
project_id = "$PROJECT"
[db]
major_version = 17
port = $DB_PORT
shadow_port = $SHADOW_PORT
[api]
port = $API_PORT
[studio]
port = $STUDIO_PORT
[inbucket]
port = $MAIL_PORT
[db.pooler]
port = $POOLER_PORT
[analytics]
port = $ANALYTICS_PORT
vector_port = $VECTOR_PORT
[edge_runtime]
inspector_port = $INSPECTOR_PORT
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
node --input-type=module - "$WORK/status.env" "$WORK/local-s3.env" "$API_PORT" <<'JS'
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
assert.equal(url.port,process.argv[4]);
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
