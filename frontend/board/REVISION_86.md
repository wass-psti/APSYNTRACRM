# Revision 86 — Default Sort panel save affordance

Apply after Revision 85. The empty Sort panel displays a disabled Save as new view button with the shared tooltip “No changes were made” on hover or keyboard focus. A wrapper receives pointer and focus events while the actual button remains disabled. The disabled + New sort button is restored and the initial row does not reserve space for a nonexistent remove control. Existing selected-state sort controls and drag controller remain unchanged. No persistence implementation or database changes.

Validation: targeted toolbar and presentation tests, isolated Chromium fixture using the actual renderer, CSS and shared tooltip controller under the original CSP. Full live CRM not tested.
