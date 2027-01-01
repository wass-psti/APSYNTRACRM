#!/usr/bin/env bash
set -euo pipefail
[[ $# -eq 1 && -d "$1" ]] || { echo 'Usage: run-selective-plan-attribution.sh ABSOLUTE_DIR' >&2; exit 2; }
export FRT02B1_SELECTIVE_DIR="$(realpath "$1")"
cd "$(git rev-parse --show-toplevel)"
sha256sum -c "$FRT02B1_SELECTIVE_DIR/DEPENDENCIES.sha256"
(cd "$FRT02B1_SELECTIVE_DIR" && sha256sum -c DIAGNOSTIC.sha256)
source_script=scripts/cp-frt-flow03g-disposable-lifecycle-acceptance.sh
line='psql_in < sql/tests/cp-frt-register-facets-02b-performance.sql'
[[ "$(grep -Fxc "$line" "$source_script")" -eq 1 ]] || { echo 'Unexpected fixture source' >&2;exit 2; }
runner="$(mktemp scripts/frt02b1-selective.XXXXXX.sh)"
trap 'rm -f "$runner"' EXIT
python3 - "$source_script" "$runner" <<'PY'
from pathlib import Path
import sys
s=Path(sys.argv[1]).read_text()
target='psql_in < sql/tests/cp-frt-register-facets-02b-performance.sql'
assert s.count(target)==1
replacement=r'''psql_in < "$FRT02B1_SELECTIVE_DIR/01-disposable-baseline.sql"
psql_in < "$FRT02B1_SELECTIVE_DIR/cp-frt-register-shared-02b1-CANDIDATE.sql"
# Each psql invocation is a separate backend and the seed rolls back.
# Default-mode clean attribution: both start orders, both roles, fresh and
# symmetrically warmed. Then replicate the asymmetric Finance (old cold/new warm)
# failure; forced plan modes are diagnostic-only, never release evidence.
for actor in finance requestor; do
 for scenario in fresh warmed; do
  for first in old new; do
   psql_in -v scenario="$scenario" -v actor="$actor" -v first="$first" -v plan_mode=auto -v capture_plans=false < "$FRT02B1_SELECTIVE_DIR/selective-plan-attribution.sql"
  done
 done
done
psql_in -v scenario=asymmetric -v actor=finance -v first=old -v plan_mode=auto -v capture_plans=false < "$FRT02B1_SELECTIVE_DIR/selective-plan-attribution.sql"
for mode in force_custom_plan force_generic_plan; do
 psql_in -v scenario=fresh -v actor=finance -v first=old -v plan_mode="$mode" -v capture_plans=false < "$FRT02B1_SELECTIVE_DIR/selective-plan-attribution.sql"
done
# Separate instrumented sessions. Capture actual nested custom/generic plans,
# tagged with exact function call ordinal. Disregard their timings for gates.
for scenario in plans-fresh plans-asymmetric; do
 psql_in -v scenario="$scenario" -v actor=finance -v first=old -v plan_mode=auto -v capture_plans=true < "$FRT02B1_SELECTIVE_DIR/selective-plan-attribution.sql"
done
psql_in < "$FRT02B1_SELECTIVE_DIR/cp-frt-register-shared-02b1-ROLLBACK.sql"
psql_in < "$FRT02B1_SELECTIVE_DIR/04-disposable-rollback-check.sql"'''
Path(sys.argv[2]).write_text(s.replace(target,replacement))
PY
bash "$runner"
