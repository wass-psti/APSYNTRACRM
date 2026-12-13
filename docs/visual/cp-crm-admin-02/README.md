# CRM navigation and administration

These Chromium captures compare synthetic accounts on the existing UI and the redesigned UI. Each pair uses the same viewport and sample records. The shell and Settings baseline uses e1a296f. Role and team fixtures use the prior renderers from the same checkout. No real people or account changes are shown.

## Sidebar and settings

The sidebar previously kept the same list structure and pale active row. Its legacy unlayered CSS with high specificity overrode the first new background and active state. The signed rail now has its own cascade layer and a workspace-specific application disclosure. Searching includes folded applications and their subpages. Clearing search restores the previous fold. The compact rail keeps its direct destinations.

The Settings category index moves focus without replacing open forms. Appearance uses the existing account theme and browser preference. Settings and the account menu share a single theme owner. The React control uses the existing shell bundle, Tailwind namespace, shadcn button and Lucide icons. No extra package is required.

| Surface | Before | After |
|---|---|---|
| Desktop, 1440 × 900 | ![Old account](settings-before.jpg) | ![New account and signed rail](settings-after.jpg) |
| Mobile, 390 × 900 | ![Old mobile settings](mobile-before.jpg) | ![New mobile settings](mobile-after.jpg) |
| Other states | ![Expanded phone navigation](sidebar-mobile.jpg) | ![Compact desktop](sidebar-compact.jpg) |

## Role configuration

The catalog search moved from approximately 1,168 to 464 pixels from the top on the desktop fixture and from 2,087 to 691 pixels on mobile. The same proposal and operational assignment paths remain separate. Use the capability selector to focus on one permission column.

| Surface | Before | After |
|---|---|---|
| Desktop | ![Old role catalog](roles-before-1440.jpg) | ![New role catalog](roles-after-1440.jpg) |
| Mobile | ![Old mobile catalog](roles-before-390.jpg) | ![New mobile catalog](roles-after-390.jpg) |

## Teams

Use the member filter, name sort, reset control and profile details to review the existing directory. Mobile member cards retain the management actions.

| Surface | Before | After |
|---|---|---|
| Desktop | ![Old Teams](teams-before.png) | ![New Teams](teams-after.png) |
| Mobile | ![Old people list](people-before.png) | ![New people list](people-after.png) |

## Reproduction

Build with npm run build:cloudflare:production first. Set CHROME_BIN to a Chromium executable. Run the following from the repository root. Set CAPTURE to a writable directory to save shell comparisons. The hosted flag on the shell test loads production assets with isolated fixture markup.

~~~sh
node scripts/cp-crm-admin-02-browser.mjs
node scripts/role-workspace-browser.mjs
node scripts/teams-browser-acceptance.mjs
~~~

The shell checks rendered colors, overflow, disclosure, nested search, keyboard behavior and theme persistence. Team and role tests use simulated data. Live production role mutations are outside this visual acceptance.
