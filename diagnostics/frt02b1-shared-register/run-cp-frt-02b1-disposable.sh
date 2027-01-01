#!/usr/bin/env bash
set -euo pipefail
[[ $# -eq 1 && -d "$1" ]] || { echo 'Usage: run-cp-frt-02b1-disposable.sh ABSOLUTE_CANDIDATE_DIR' >&2; exit 2; }
export FRT02B1_DIR="$(realpath "$1")"
cd "$(git rev-parse --show-toplevel)"
sha256sum -c "$FRT02B1_DIR/DEPENDENCIES.sha256"
(cd "$FRT02B1_DIR" && sha256sum -c CANDIDATE.sha256)
source_script=scripts/cp-frt-flow03g-disposable-lifecycle-acceptance.sh
line='psql_in < sql/tests/cp-frt-register-facets-02b-performance.sql'
[[ "$(grep -Fxc "$line" "$source_script")" -eq 1 ]] || { echo 'Unexpected original lifecycle source' >&2; exit 2; }
runner="$(mktemp scripts/frt02b1-candidate.XXXXXX.sh)"
trap 'rm -f "$runner"' EXIT
# Existing setup/semantic tests execute unchanged, including the old v1 hash
# gate. Only append candidate work just before the original final benchmark.
# Keep every benchmark failure visible. If either fails, release is held.
python3 - "$source_script" "$runner" <<'PY'
from pathlib import Path
import sys
s=Path(sys.argv[1]).read_text()
target='psql_in < sql/tests/cp-frt-register-facets-02b-performance.sql'
assert s.count(target)==1
replacement=r'''psql_in < "$FRT02B1_DIR/01-disposable-baseline.sql"
psql_in < "$FRT02B1_DIR/cp-frt-register-shared-02b1-CANDIDATE.sql"
psql_in < "$FRT02B1_DIR/02-disposable-equivalence.sql"
official_status=0
psql_in < sql/tests/cp-frt-register-facets-02b-performance.sql || official_status=$?
paired_status=0
psql_in < "$FRT02B1_DIR/03-disposable-paired-performance.sql" || paired_status=$?
psql_in < "$FRT02B1_DIR/cp-frt-register-shared-02b1-ROLLBACK.sql"
psql_in < "$FRT02B1_DIR/04-disposable-rollback-check.sql"
printf 'CP_FRT_02B1_GATE_RESULTS official=%s paired=%s prior_outstanding=%s\n' "$official_status" "$paired_status" "$old_benchmark_status"
if [[ "$official_status" != 0 || "$paired_status" != 0 ]]; then exit 1; fi'''
Path(sys.argv[2]).write_text(s.replace(target,replacement))
PY
bash "$runner"
