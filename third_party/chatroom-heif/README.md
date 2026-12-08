# Chatroom HEIF decoder — corresponding source and reproducible build

This directory retains the exact upstream archives for libheif 1.23.7
and libde265 1.1.3, their license texts, a pinned isolated build recipe,
and the independently replaceable generated JavaScript module.
Both libraries are distributed under the GNU LGPL v3; consult the
included COPYING texts and source headers for the complete terms.

The sources are unchanged. The build recipe uses libde265's supported
CMake build rather than the older autotools-based path in libheif's
upstream Emscripten helper. It links the verified static library into
the separate decoder module, with WebAssembly and unsafe evaluation
disabled, no encoder or unrelated codec enabled, and no application
source or credentials mounted. The module is loaded by the existing
same-origin worker and is not embedded in the React host bundle.
Users may obtain, inspect, modify, rebuild and substitute a compatible
decoder module subject to the applicable licenses.

To rebuild, use scripts/build-chatroom-heif-decoder.sh with Docker on
an ARM64 host. The script verifies source hashes in the container and
compares the resulting artifact with the retained module; a mismatch
requires investigation, not an automatic replacement. Normal CRM builds
use the retained, hash-checked module and do not run Docker.
