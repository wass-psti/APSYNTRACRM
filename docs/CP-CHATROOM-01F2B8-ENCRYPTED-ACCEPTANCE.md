# CP-CHATROOM-01F.2B.8 — Encrypted legacy HTTP acceptance

The existing native HTTP qualification uses valid and malformed fixtures but
previously lacked genuinely password-encrypted legacy documents. The new
test-only extension fetches three published Apache POI regression fixtures
from immutable commit fdc4075bab35dac78ac49f033ba575f1b8a9b41e. Each file is
size-checked and SHA-256 checked before entering the disposable network-disabled
container. The files are not bundled with CRM assets or committed to this
repository. No new runtime dependency or credential is introduced.

Source and provenance:
- https://github.com/apache/poi/tree/fdc4075bab35dac78ac49f033ba575f1b8a9b41e/test-data
- https://github.com/apache/poi/blob/fdc4075bab35dac78ac49f033ba575f1b8a9b41e/legal/LICENSE
- https://github.com/apache/poi/blob/fdc4075bab35dac78ac49f033ba575f1b8a9b41e/legal/NOTICE

The upstream TestHxxFEncryption suite identifies password_password_cryptoapi.doc
and password.xls as encrypted Office documents. The upstream TestEncryptedFile
suite identifies Password_Protected-hello.ppt as requiring a password.

Acceptance: all three native HTTP requests, without passwords, return 422
rather than a successful PDF; the source file hashes remain unchanged and the
existing temporary-directory cleanup assertion passes. All prior qualification
assertions remain intact. Password-protected RTF is not a supported encryption
format. Actual provider-to-native cancellation and hosted signed-account
acceptance remain separate gates.
