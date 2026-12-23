# Palette-preserving sidebar refinement

The previous signed-navigation layer used a fixed navy background and saturated
selection in both themes. The revised layer takes its surface, ink, divider,
hover and selection from the existing workspace shell. The logo and board
icon colors remain unchanged. Routes, app ordering, workspace scope, access,
and theme preferences are not modified.

- Group labels and rows share a smaller, more consistent spacing scale.
- The current page gets an inset marker, including a selected nested view.
  Its parent provides context rather than a second page marker. A collapsed
  app or compact rail keeps the marker on the parent.
- The disclosure, search, workspace picker, and navigation remain the same
  controls. The expanded phone layout retains 44px targets; focus is visible
  and color is not the only distinction for the current selection.
- Includes the existing desktop and phone application fold, search through
  folded apps and nested links, and in-app navigation fallback when folded.

The Chromium fixture uses the shipped shell and existing synthetic accounts.
It checks the shared theme colors and marker in both modes at 1440, 1024, 768,
390 and 320 pixels; it also checks mobile targets, compact rail, fold/search
behavior, and nested navigation. Run the existing browser from the repository
root after a production build:

```sh
CHROME_BIN=/path/to/chromium node scripts/cp-crm-admin-02-browser.mjs
```
