# CP-CRM-APP-SIDEBAR-01D | TradeLink

TradeLink's five existing app-level destinations share one definition between the CRM sidebar and the TradeLink portal: Create New, All Documents, Activity, Analytics and User Manual. The sidebar uses the existing signed Create New capability once TradeLink resolves its workspace context. Before that resolution it shows the four read destinations for the already-visible parent; a signed reviewer without create access sees Create New disabled, as in the portal.

Document types, active document and draft IDs, preview, PDF export, creation and approval workflows stay inside TradeLink. Links use canonical URLs and the existing hashchange handler, including its unsaved-edit confirmation and recovery behavior. The legacy/React portal links remain available on mobile, on a collapsed group, and while searching. No production data, role, API or dependency change is required.

Acceptance: five canonical links for a creator; reviewer cannot activate Create New; record and draft edit deep links retain their old behavior; cancelling a sidebar navigation restores the exact prior route with unsaved values intact; four Chromium sizes preserve the existing fallback and current link; signed hosted acceptance checks navigation only, without editing any real document.
