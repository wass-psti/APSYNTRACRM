#!/bin/bash
# Disposable synthetic qualification. No CRM installation, server, credentials,
# production data, or public conversion endpoint is required.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
fixtures="$here/../fixtures/chatroom-office"
platform=${1:-linux/arm64}
case "$platform" in
  linux/arm64)
    image=gotenberg/gotenberg@sha256:ac680103c32f5b681a1da16cac8a75bba6c4b76a0100b52e3d9282bdd7ca8395 ;;
  linux/amd64)
    image=gotenberg/gotenberg@sha256:4383212b9d16839fcce082b246ac690170f116c740f0e3f9c7b17a24b0ff3f8c ;;
  *) echo "Unsupported qualification architecture." >&2; exit 2 ;;
esac
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
mkdir -p "$work/legacy" "$work/invalid" "$work/mismatch" "$work/out"
for name in word.doc sheet.xls slides.ppt rich.rtf; do
  cp -- "$fixtures/$name" "$work/legacy/$name"
done
for ext in doc xls ppt rtf; do
  printf 'Synthetic malformed document, not an Office binary.\n' > "$work/invalid/broken.$ext"
done
cp "$work/legacy/sheet.xls" "$work/mismatch/workbook-as-word.doc"
cp "$work/legacy/word.doc" "$work/mismatch/word-as-slides.ppt"
cp "$work/legacy/slides.ppt" "$work/mismatch/slides-as-sheet.xls"
head -c 512 "$work/legacy/word.doc" > "$work/mismatch/truncated.doc"
printf '{\\rtf1 synthetic truncated text' > "$work/mismatch/truncated.rtf"
docker run --rm --network none --platform "$platform" --cpus 2 --memory 2g \
  --pids-limit 128 --read-only --tmpfs /tmp:rw,size=512m \
  --user "$(id -u):$(id -g)" \
  --mount "type=bind,src=$here,dst=/converter,readonly" \
  --mount "type=bind,src=$work/legacy,dst=/fixtures/legacy,readonly" \
  --mount "type=bind,src=$work/invalid,dst=/fixtures/invalid,readonly" \
  --mount "type=bind,src=$work/mismatch,dst=/fixtures/mismatch,readonly" \
  --mount "type=bind,src=$work/out,dst=/out" \
  --entrypoint /bin/bash "$image" /converter/qualify-in-container.sh
# Optional independent macOS PDFKit verification. The format-gate assertions
# above run on either supported host; this adds page and text checks on macOS.
if [ "$(uname -s)" = Darwin ] && command -v swift >/dev/null; then
  swift "$fixtures/verify-pdf.swift" "$work/out/legacy/word.doc/preview.pdf" 2 CP-OFFICE-WORD CP-WORD-PAGE-TWO
  swift "$fixtures/verify-pdf.swift" "$work/out/legacy/sheet.xls/preview.pdf" 2 CP-OFFICE-XLS CP-XLS-SHEET-TWO 12345 67890
  swift "$fixtures/verify-pdf.swift" "$work/out/legacy/slides.ppt/preview.pdf" 2 CP-OFFICE-PPT CP-PPT-SLIDE-TWO
  swift "$fixtures/verify-pdf.swift" "$work/out/legacy/rich.rtf/preview.pdf" 2 CP-OFFICE-RTF CP-RTF-PAGE-TWO
fi
