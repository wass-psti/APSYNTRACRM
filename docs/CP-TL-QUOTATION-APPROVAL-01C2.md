# CP-TL-QUOTATION-APPROVAL-01C.2

Source-only read projection candidate. Extends the existing signed review
stage, assigned list/detail, shared query, review receipt and revision
bundle contracts with a quotationApproval object. The projection contains
the immutable required stage identities, captured display names, original
approval timestamps, optional live validation timestamps, completion, and
negative decision evidence. PHP centavos are serialized as exact strings.
Old document workflows remain on their existing two-stage fields.

Tests cover four signed reviewer assignments, unassigned creator denial,
immutable display-name capture, live validation receipt and frozen history.
The frontend must validate and consume the new object before configuration
is activated. Actual notification and PDF presentation remain separate.
