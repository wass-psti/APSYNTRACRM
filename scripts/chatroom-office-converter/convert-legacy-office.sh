#!/bin/bash
# Internal conversion primitive. Invoke only in an isolated, network-disabled
# container using a per-request source and output directory. No HTTP listener.
set -euo pipefail
if [ "$#" -ne 3 ]; then
  echo "Usage: convert-legacy-office.sh FORMAT SOURCE OUTPUT_DIRECTORY" >&2
  exit 2
fi
format="$1"
source_file="$2"
output_directory="$3"
case "$format" in
  doc) filter="MS Word 97" ;;
  xls) filter="MS Excel 97" ;;
  ppt) filter="MS PowerPoint 97" ;;
  rtf) filter="Rich Text Format" ;;
  *) echo "Unsupported document format." >&2; exit 3 ;;
esac
if [ ! -f "$source_file" ] || [ -L "$source_file" ] ||
   [ ! -d "$output_directory" ] || [ -L "$output_directory" ]; then
  echo "Document input or output directory unavailable." >&2
  exit 3
fi
max_bytes=20971520
size=$(stat -c %s -- "$source_file")
if [ "$size" -lt 1 ] || [ "$size" -gt "$max_bytes" ]; then
  echo "Document exceeds the preview size limit." >&2
  exit 3
fi
output_file="$output_directory/preview.pdf"
if [ -e "$output_file" ] || [ -L "$output_file" ]; then
  echo "Preview output already exists." >&2
  exit 3
fi
umask 077
work=$(mktemp -d "${TMPDIR:-/tmp}/chatroom-office.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
mkdir -p "$work/input" "$work/output" "$work/profile/user" "$work/home"
cp -- "$source_file" "$work/input/source.$format"
# Office 97-2003 compound documents share a signature; the explicit import
# filter below distinguishes Word, Excel and PowerPoint. RTF is not plain text.
if [ "$format" = rtf ]; then
  prefix=$(head -c 6 "$work/input/source.$format")
  case "$prefix" in '{\rtf'[1-9]) ;; *) echo "Invalid RTF signature." >&2; exit 3 ;; esac
else
  prefix=$(od -An -tx1 -N8 "$work/input/source.$format" | tr -d ' \n')
  if [ "$prefix" != d0cf11e0a1b11ae1 ]; then
    echo "Invalid legacy Office signature." >&2
    exit 3
  fi
fi
# This isolated profile is not a user's office profile. No macro execution or
# external link updates are required for preview generation.
cat > "$work/profile/user/registrymodifications.xcu" <<'XML'
<?xml version="1.0" encoding="UTF-8"?>
<oor:items xmlns:oor="http://openoffice.org/2001/registry">
  <item oor:path="/org.openoffice.Office.Common/Security/Scripting">
    <prop oor:name="MacroSecurityLevel" oor:op="fuse"><value>3</value></prop>
  </item>
</oor:items>
XML
export HOME="$work/home"
# Preserve standalone timeout behavior; service mode owns the process group.
timeout_args=()
if [ "${CHATROOM_OFFICE_PRIVATE_SERVICE:-}" = 1 ]; then
  timeout_args+=(--foreground)
fi
if timeout "${timeout_args[@]}" --kill-after=5s 30s soffice \
  "-env:UserInstallation=file://$work/profile" \
  --headless --nologo --nodefault --norestore \
  "--infilter=$filter" --convert-to pdf --outdir "$work/output" \
  "$work/input/source.$format" > "$work/conversion.log" 2>&1; then
  :
else
  status=$?
  if [ "$status" -eq 124 ] || [ "$status" -eq 137 ]; then
    echo "Document conversion timed out." >&2
    exit 5
  fi
  echo "Document conversion unavailable." >&2
  exit 4
fi
pdf="$work/output/source.pdf"
if [ ! -s "$pdf" ] || [ "$(head -c 5 "$pdf")" != "%PDF-" ] ||
   [ "$(stat -c %s -- "$pdf")" -gt "$max_bytes" ]; then
  echo "Document conversion produced no usable preview." >&2
  exit 4
fi
# Never overwrite an existing output or the caller's original attachment.
(set -C; cat "$pdf" > "$output_file")
printf 'OFFICE_PREVIEW_READY\n'
