# Revision 85 — Sort rule drag interaction correction

Apply over Revision 84.

- The drag grip is disabled when the Sort by panel contains only one rule (selected or not).
- With multiple rules, dragging starts only on an enabled grip after a four-pixel movement threshold.
- The original sort row occupies the dashed drop slot, including its faded column and direction controls. No extra placeholder is appended, and the total row area height stays unchanged.
- Entering another row's area moves the dragged row into that position and shifts the neighboring row. Gaps and non-row areas do not trigger reordering.
- Dropping within the row list commits its order through the existing sort state handler. Escape, pointer cancellation, loss of capture, window blur, menu closure, and dropping outside the list cancel the gesture.
- The existing first-populated-rule sorting behavior and unsaved view limitation remain unchanged. No database writes or dependencies added.

Verification: 35 targeted Node acceptance tests passed, JavaScript syntax checks passed, and an isolated Chromium fixture using the actual renderer, stylesheet and drag controller confirmed the single-rule lock, handle-only drag, dashed in-row outline, fixed row-list height, reordering, commit and Escape cancellation. Browser navigation was blocked by the environment; the fixture was rendered using setContent and simulated the downstream state commit. The complete CRM and live authenticated integration were not tested.
