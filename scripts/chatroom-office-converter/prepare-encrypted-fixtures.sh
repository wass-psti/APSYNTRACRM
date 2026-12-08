#!/bin/bash
# Test-only upstream fixtures. Never download from a caller-supplied URL.
# Apache POI regression corpus, pinned commit and independent SHA-256 hashes.
set -euo pipefail
destination="${1:?Provide a disposable fixture directory}"
test -d "$destination"
pin=fdc4075bab35dac78ac49f033ba575f1b8a9b41e
fetch_fixture() {
  local path="$1" name="$2" expected="$3" size="$4"
  local temporary
  temporary=$(mktemp "$destination/.encrypted-fixture.XXXXXXXX")
  if ! curl --proto '=https' --proto-redir '=https' --fail --location --silent --show-error \
       --connect-timeout 10 --max-time 30 \
       "https://raw.githubusercontent.com/apache/poi/$pin/test-data/$path" \
       --output "$temporary" ||
     ! printf '%s  %s\n' "$expected" "$temporary" | sha256sum --check --status ||
     [ "$(wc -c < "$temporary")" -ne "$size" ]; then
    rm -f -- "$temporary"
    echo "Encrypted test fixture integrity failed: $name" >&2
    return 1
  fi
  chmod 644 "$temporary"
  mv -- "$temporary" "$destination/$name"
  printf 'Verified pinned encrypted fixture: %s (%s bytes)\n' "$name" "$size"
}
fetch_fixture document/password_password_cryptoapi.doc encrypted.doc f2d0dc59ad7ec2356695ad5dc550057052a4017d5f1eb46e887297f5089896fb 27136
fetch_fixture spreadsheet/password.xls encrypted.xls 3ad12a829132d9c157d213c623af9c534b1449c42e93ab39b17ca53c909ac412 22528
fetch_fixture slideshow/Password_Protected-hello.ppt encrypted.ppt 8d0dd9f53317a720687cf5234af0c021fab665194b09b9bb56a3f71b495bf45a 10752
