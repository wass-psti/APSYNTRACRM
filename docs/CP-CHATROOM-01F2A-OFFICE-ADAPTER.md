# CP-CHATROOM-01F.2A — Private legacy conversion primitive

This increment qualifies the native engine boundary without activating an
HTTP service, altering the CRM Worker, creating credentials or changing
existing authorization. It is not production Office preview integration.

The internal converter accepts an explicit DOC, XLS, PPT or RTF format,
a server-owned source path, and a separate per-request output directory.
It uses a fresh LibreOffice profile, a strict file signature and import
filter, the existing 20 MiB preview limit, a bounded process timeout and a
new preview.pdf output. No original file is overwritten. The calling
container must provide isolation and lifecycle management; the script is not
an authorization boundary or a public-facing request handler.

The engine is Gotenberg 9.12.0 / LibreOffice 26.8.3.1 with the exact ARM64
and AMD64 OCI manifest digests pinned in the qualification runner. The runner
uses only synthetic fixtures retained by PR #1217. It runs a disposable,
network-disabled container with a read-only root filesystem, read-only input
mounts, a temporary writable area, 2 CPU and 2 GiB RAM allocation.

Run from an existing repository checkout or a CI runner with Docker:

    bash scripts/chatroom-office-converter/qualify.sh linux/arm64
    bash scripts/chatroom-office-converter/qualify.sh linux/amd64

Both architectures passed 13/13 format-identification cases: four valid
legacy documents, four mislabeled text files, three cross-format Office
binaries and two truncated inputs. Both passed four additional input/output
guards for empty, oversized and unsupported input and an existing preview
output. Independent PDFKit page counts and ten text markers passed for all
four outputs on both architectures; the source fingerprints matched.

The strict import filters are important because the original engine's
automatic import accepted malformed inputs as text. This primitive is not
a complete Office parser. Password-protected legacy Office documents,
additional historic binary variants, complex layouts, process cancellation
through the service transport, and operational acceptance remain outstanding.
Do not interpret successful PDF output alone as proof of general layout
fidelity.

The production integration requires an approved private native execution
environment. The current CRM deployment is an assets-only Cloudflare Worker.
A same-origin Worker endpoint with a private converter binding is recommended;
Cloudflare Containers require Workers Paid and linux/amd64 images. Do not
provision the service or enable billing without approval.

The future endpoint must retrieve the exact existing attachment through the
caller's signed Storage read and current RLS, using the same object identity
and expected length. It must not forward the caller's token to the converter,
grant a service role, expose arbitrary filesystem paths or introduce public
conversion routes. The converter receives only document bytes and a format
enum, returns transient PDF bytes, and never writes a derived object to
production Storage. The original download remains unchanged. Qualify
transport cancellation, expiry, denial, malformed/encrypted fallback and
bounded resource use before activation.
