# Revision 102 — Add PTO date validation and automatic end date

Apply after Revision 101. Changes are isolated to the Created by profile PTO preview.

- Use field-local red validation borders and plain red messages directly below invalid inputs, with aligned input tops and accessible error descriptions.
- Opt the PTO date fields out of generic input-experience validation decoration; retain native date pickers.
- Selecting/changing a valid start date automatically copies it to End date, including native Today selection when it changes the value. End date remains independently editable; duplicate input/change events do not reset it.
- Earlier end dates remain selectable to allow the explicit range warning; same-day dates are valid. Empty touched fields show the required message. Cancel/close resets values and errors.
- Preserve the existing disabled Add button and backend-unavailable notice. No PTO writes or database changes.

Validation: 9 profile-specific Node tests passed. Isolated Chromium fixture exercised actual renderer, controller, styles and input enhancer; date input changes, independent end-date edits, errors, alignment, reset, dark mode and disabled submission passed. Direct navigation was blocked; native calendar popup clicks and full authenticated CRM integration were not tested.
