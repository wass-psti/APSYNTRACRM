#!/usr/bin/env bash
# Separate diagnostic runner; never replaces the original release CI gate.
set -euo pipefail
[[ $# -eq 1 && -f "$1" ]] || { echo 'Usage: run-frt02b-attribution-disposable.sh ABSOLUTE_DIAGNOSTIC_SQL' >&2; exit 2; }
SQL="$(realpath "$1")"
ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"
source_script=scripts/cp-frt-flow03g-disposable-lifecycle-acceptance.sh
printf '%s  %s\n' 899e28d71353532af052c60874a9a19d62848674170a115475a1633ae00f9c1b "$source_script" | sha256sum --check --status
printf '%s  %s\n' 4dbf4c996283163b46ec6f677c77224ffd7d8a7de42ee850f9cb15e58eeef340 "$SQL" | sha256sum --check --status
line='psql_in < sql/tests/cp-frt-register-facets-02b-performance.sql'
[[ "$(grep -Fxc "$line" "$source_script")" -eq 1 ]] || { echo 'Unexpected lifecycle source' >&2; exit 2; }
runner="$(mktemp scripts/frt02b-attribution.XXXXXX.sh)"
trap 'rm -f "$runner"' EXIT
export FRT02B_DIAGNOSTIC_SQL="$SQL"
# Retain every fixture and prior acceptance assertion. The separate diagnostic
# substitutes just the final 10k performance call in the temporary script;
# the unchanged release workflow and original source are never edited.
awk -v target="$line" '$0==target{print "psql_in < \"$FRT02B_DIAGNOSTIC_SQL\""; next}{print}' "$source_script" > "$runner"
echo 'FRT_DIAGNOSTIC_HOST_BEFORE'
date -u
nproc
lscpu | grep -E '^(CPU\(s\)|Model name|Virtualization|Hypervisor vendor|Thread\(s\) per core):' || true
cat /sys/fs/cgroup/cpu.stat /proc/loadavg 2>/dev/null || true
set +e
bash "$runner"
status=$?
set -e
echo 'FRT_DIAGNOSTIC_HOST_AFTER'
date -u
cat /sys/fs/cgroup/cpu.stat /proc/loadavg 2>/dev/null || true
exit "$status"
