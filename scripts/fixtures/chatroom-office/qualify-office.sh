#!/bin/bash
set -euo pipefail
cd /work
export HOME=/tmp
convert() {
  timeout 60s soffice -env:UserInstallation=file:///tmp/cp-office-profile --headless --nologo --nodefault --norestore --convert-to "$1" --outdir "$2" "$3"
}
convert 'doc:MS Word 97' legacy input/word.fodt
convert 'xls:MS Excel 97' legacy input/sheet.fods
convert 'ppt:MS PowerPoint 97' legacy input/slides.fodp
cp input/rich.rtf legacy/
sha256sum legacy/* > originals.sha256
for f in legacy/*; do
 convert pdf pdf "$f"
 test -s "pdf/$(basename "${f%.*}").pdf"
done
sha256sum -c originals.sha256
