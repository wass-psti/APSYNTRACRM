#!/usr/bin/env bash
# Called only after validation, within the serialized main workflow.
set -euo pipefail

die() {
  echo "::error::$1" >&2
  exit 1
}
: "$GITHUB_SHA" "$GITHUB_OUTPUT" "$GITHUB_STEP_SUMMARY"
[[ "$GITHUB_SHA" =~ ^[0-9a-f]{40}$ ]] || die "Invalid validated revision."
checked_out="$(git rev-parse HEAD)" || die "Cannot inspect checkout."
[[ "$checked_out" == "$GITHUB_SHA" ]] || die "Checkout differs from validated revision."

remote="$(git ls-remote --exit-code origin refs/heads/main)" || die "Cannot inspect current main."
read -r current_main ref <<< "$remote" || die "Cannot parse current main."
[[ "$current_main" =~ ^[0-9a-f]{40}$ ]] || die "Invalid current main revision."
[[ "$ref" == "refs/heads/main" ]] || die "Unexpected main reference."
[[ "$remote" == "$current_main"$'\t'"refs/heads/main" ]] || die "Unexpected main reference output."

if [[ "$current_main" == "$GITHUB_SHA" ]]; then
  echo "deploy=true" >> "$GITHUB_OUTPUT"
  echo "Production release intent matches validated main revision: $GITHUB_SHA" >> "$GITHUB_STEP_SUMMARY"
else
  echo "deploy=false" >> "$GITHUB_OUTPUT"
  {
    echo "Production release superseded before deployment. No upload was attempted."
    echo "Validated revision: $GITHUB_SHA"
    echo "Current main: $current_main"
    echo "If no newer frontend run is queued, dispatch the existing workflow on current main."
  } >> "$GITHUB_STEP_SUMMARY"
fi
