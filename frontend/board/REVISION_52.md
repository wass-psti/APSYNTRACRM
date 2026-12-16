# Board Revision 52

## Scope
- Added a self-contained **Change item terminology** modal opened from **Board options → Settings → Change item terminology**.
- Matched the requested hover behavior for:
  - unselected radio circles (darker black on hover),
  - selected blue radio circles (darker blue on hover),
  - **Cancel** button hover state,
  - **Change** button hover state with darker blue.
- Preserved prior Revision 51 permissions tooltip work.

## Notes
- The uploaded ZIP only contains the board module, not the full CRM integration layer. Because of that, the terminology modal is implemented locally inside this board package and updates the visible primary-column terminology button text directly.
- A `mb-board-terminology-changed` custom event is dispatched after applying a new term so the host app can observe the change if needed.
