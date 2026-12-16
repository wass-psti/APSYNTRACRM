# Revision 72 — Sort selector rendering fix

Apply over Revision 71 at the CRM root. The two Sort selects now opt out of the shared progressive select enhancer through its existing `data-aps-select-native` contract. Their native values and existing delegated change handlers remain authoritative. This prevents the global select wrapper from competing with the Sort panel's own controls. The selectors retain their native option menus; the visible closed controls use a single custom chevron, a 32 px border box, readable 14 px labels, independent chevron hover and corrected alignment. No app.js, backend, permissions or schema changes. The grip remains decorative; multiple rules and saved views remain unsupported.

Validation: targeted Node tests and isolated Chromium with actual CRM CSS, the actual select enhancer (mocked positioning dependency), and existing pointer handlers. Live signed CRM and the full build were not tested.
