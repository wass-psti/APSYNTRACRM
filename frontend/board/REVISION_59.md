# Revision 59 — Reference empty-state artwork

Based on R58 (R57 functional behavior retained). The empty-state SVG approximation is replaced with the exact uploaded WebP reference crops: light theme (389 × 291) and dark theme (361 × 270). These files are unmodified. The dark artwork is composited using CSS lighten to blend the reference's near-black background into the CRM's dark modal without changing the modal theme. Both variants use the existing responsive artwork footprint. No history retrieval, actions, SQL, or authorization logic changed.

Apply this overlay at the CRM root after R58. The two image files must remain beside board-archive-history.js. The supplied raster artwork is not the original vector source; resolution and compression are limited to the uploads. Verify usage rights before distributing the reference artwork publicly.
