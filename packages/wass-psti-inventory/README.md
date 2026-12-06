# CP-INV-CRM-01B — WASS/PSTI Inventory synthetic frontend

Next.js static export and native CRM React host share the same TypeScript components and deterministic synthetic transaction model. The CRM native host uses a separately packaged Vite library bundle with Shadow DOM isolation; it does not embed an iframe or change the CSP. The static preview path is public synthetic content, not an authentication boundary.

Native navigation uses the existing Work Management application ownership and signed-context lifecycle. No new role, board, grants, credentials, database tables or RPCs. No demo records are persisted across unmount/reload. Native theme follows the existing CRM HTML theme attribute. Source-owned shadcn-style Button/Card/Dialog/Sheet/Select/Table/Tabs components use native browser controls; no extra component dependency is introduced.

Eight views: dashboard, stock catalog, location hierarchy, stock movements, transfers (draft/approve/dispatch/partial receiving), requisitions (approve/issue/return), purchasing (synthetic supplier and PO references/receiving), reports with CSV. Transfer quantities and requisition/PO receipts are validated against available stock or outstanding quantity. Stock is tracked by company, location, SKU and unit. Demo quantities are whole units; costs use illustrative PHP unit values, not accounting-grade valuation. Procurement creation remains with Material Sourcing; the preview never calls procurement RPCs.

CI builds the locked package, executes domain and browser scenarios, packages the existing CRM artifact, checks navigation and CSP, and runs a signed-context **fixture** host acceptance. Actual signed-in hosted acceptance and verified production release are separate gates. No training or gradient descent.
