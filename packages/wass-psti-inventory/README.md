# CP-INV-CRM-01A — isolated frontend preview

Source-only, synthetic data. No CRM navigation, production packaging, authentication, database, or role changes in this candidate. The existing root Vite build is unchanged. This is not an operational inventory application.

Next.js App Router static export, React, strict TypeScript, Tailwind v4 and manually maintained shadcn-style Button/Card source with shadcn registry configuration. Initial pages: dashboard, inventory, transfers. Filters, CSV and validated session-only demo requests. No production transactions, approval authority, purchasing, receiving, item creation, or persistence. Stock quantities are illustrative; the dashboard counts company-specific SKUs rather than incorrectly treating identical SKU strings as shared ownership.

Hosted CI must resolve the exact direct dependency pins, generate a lockfile, run tests/typecheck/build and inspect export. Commit the generated lockfile before merge; subsequent CI must use npm ci. A browser acceptance run at the actual base path is required. Do not package or link this preview into the CRM until authenticated host navigation, session lifecycle, theme integration and static packaging are verified. The public asset path itself is not authentication. Future live inventory must use existing server-side CRM contracts and transaction-safe authoritative balances. No ML or training.

The reference screenshots and inventory specification drive the UI scope. Pending modules include item CRUD, movements, requisitions, purchasing integration, reports and physical counts. This checkpoint does not change repository visibility.
