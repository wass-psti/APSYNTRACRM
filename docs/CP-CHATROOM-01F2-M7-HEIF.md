# CP-CHATROOM-01F.2 — M7.2 portable HEIC/HEIF

Build provenance: libheif 1.23.7 and libde265 1.1.3 from verified upstream
source archives, Emscripten 3.1.61 ARM64 container pinned by SHA-256 manifest
digest. The build is network-disabled; libde265 uses its supported CMake
build because the older libheif helper assumes removed autotools files.
The exact archives, license notices, build recipe, generated module and
SHA-256 manifest are retained in third_party/chatroom-heif.

The separately packaged same-origin decoder is imported only when an HEIC
or HEIF attachment is opened. Await module initialization, check the
libheif version, select the primary image, enforce the existing preview
dimension budget before decoding and copy the interleaved RGBA channel
with validated stride and dimensions. The decoder applies container
rotation/mirroring. Release image/context handles and terminate the
disposable worker through the existing timeout/cancellation path.
No new npm dependencies, database changes, external attachment conversion
service or CSP relaxation. The original attachment download remains
backed by the existing signed Storage blob.

Local synthetic qualification: HEIC and HEIF aliases, 64x48 color fixture,
48x64 container-rotated fixture, malformed and truncated inputs, cancellation,
and original byte checks, on Chromium and Brave. The original HEIC fixture
was encoded from a synthetic red/green PNG by macOS sips; the rotated fixture
changes only the valid irot property from 0 to 3. Integrated acceptance
extends the existing desktop/light and mobile/dark browser matrix with
HEIC, HEIF, rotated HEIC and malformed HEIC, checking original native
download bytes. Safari/WebKit, Firefox/Gecko, physical mobile and genuine
signed-account HEIF acceptance remain additional delivery gates.
HEIF sequences, unusual codecs, HDR fidelity and RAW variants are not
certified by this primary-image implementation.
