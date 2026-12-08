#!/usr/bin/env bash
# Explicit developer-only rebuild; not required for ordinary frontend CI.
# Source archives and container digest are pinned. No private data is mounted.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
source_dir="$root/third_party/chatroom-heif"
image="emscripten/emsdk@sha256:c8c7a4e913d36ea1a46908153cbd992d9251f10a910fb129064ce78a54fbf0c6"
stage="$(mktemp -d)"
trap 'rm -rf -- "$stage"' EXIT
cp "$source_dir/"{libheif-1.23.7.tar.gz,libde265-1.1.3.tar.gz,sources.sha256,build-decoder.sh} "$stage/"
docker pull --platform linux/arm64 "$image"
docker run --rm --network none --platform linux/arm64 --cpus 3 --memory 4g \
  --mount "type=bind,src=$stage,dst=/work" --workdir /work \
  "$image" bash /work/build-decoder.sh
test -s "$stage/heif-build/libheif.mjs"
# Do not overwrite a qualified artifact implicitly; compare the output first.
printf 'Built module SHA-256:\n'
shasum -a 256 "$stage/heif-build/libheif.mjs"
printf 'Retained qualified module SHA-256:\n'
shasum -a 256 "$source_dir/libheif.mjs"
cmp "$stage/heif-build/libheif.mjs" "$source_dir/libheif.mjs"
printf 'Reproduction matches the retained decoder byte for byte.\n'
