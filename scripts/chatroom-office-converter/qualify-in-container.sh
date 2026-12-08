#!/bin/bash
set -euo pipefail
convert=/converter/convert-legacy-office.sh
count=0
for group in legacy invalid mismatch; do
 for file in /fixtures/"$group"/*; do
  name=$(basename "$file"); format=$(printf '%s' "$name" | awk -F. '{print $NF}')
  dir="/out/$group/$name"; mkdir -p "$dir"
  before=$(sha256sum "$file")
  if bash "$convert" "$format" "$file" "$dir"; then accepted=true;else accepted=false;fi
  if [ "$group" = legacy ]; then
   [ "$accepted" = true ] && [ -s "$dir/preview.pdf" ]
  else
   [ "$accepted" = false ] && [ ! -e "$dir/preview.pdf" ]
  fi
  [ "$before" = "$(sha256sum "$file")" ]
  printf 'FORMAT_GATE_PASS %s %s accepted=%s\n' "$group" "$name" "$accepted"
  count=$((count+1))
 done
done
[ "$count" -eq 13 ]
echo "FORMAT_GATE_TOTAL $count/13"
# Reject known unsupported and empty inputs and pre-existing outputs.
mkdir -p /out/limits
touch /out/limits/empty.doc
if bash "$convert" doc /out/limits/empty.doc /out/limits; then exit 1; fi
if bash "$convert" pdf /fixtures/legacy/word.doc /out/limits; then exit 1; fi
printf 'existing output' > /out/limits/preview.pdf
if bash "$convert" doc /fixtures/legacy/word.doc /out/limits; then exit 1; fi
[ "$(cat /out/limits/preview.pdf)" = "existing output" ]
mkdir -p /out/oversized
truncate -s 20971521 /out/oversized/oversized.doc
if bash "$convert" doc /out/oversized/oversized.doc /out/oversized; then exit 1; fi
[ ! -e /out/oversized/preview.pdf ]
echo "SIZE_FORMAT_OUTPUT_GUARDS_PASS 4/4"
