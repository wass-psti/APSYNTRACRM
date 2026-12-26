# CP-BOARD-UPDATES-10E — Final core Updates parity (non-AI)

Signed Monday.com reference was checked on December 26, 2026, in the approved temporary private QA board, visible only to the signed account. The QA board was deleted after verification. No operational items were modified. Reference: [Updates](https://support.monday.com/hc/en-us/articles/115005900249-The-Updates-Section), [Update Feed](https://support.monday.com/hc/en-us/articles/115005309885-The-Update-Feed-Inbox).

## Reference observations

- Text color menu has Text and Highlight tabs, the fixed 38-color palette, and None.
- Documented 46,000 limit counts formatted HTML characters: the private draft with 46,000 visible ASCII characters and 46,007 HTML characters showed an over-limit warning; 45,993 visible ASCII characters in a paragraph (46,000 HTML characters) did not. APS uses bounded typed JSON, not HTML: the candidate accepts 46,000 Unicode code points, subject to existing node/depth/file bounds and the new explicit JSON/envelope byte limits; it does not claim exact serialized HTML accounting.
- A scheduled root update for tomorrow at 09:00 offered **Post update** alongside Edit, Reschedule and Delete. It disappeared from Scheduled immediately and appeared as one item update timestamped now.
- A just-posted item displayed a blue numbered speech bubble (count one); empty items showed grey plus bubbles. Existing old September updates showed grey numbered bubbles. The documented recent threshold is seven days.
- Feed subscribed-board hover menu displayed **Mark all as read**, not the documentation's historical Close All wording. The synthetic post was marked unread, then read; Undo appeared and restored one unread count and the same card upon selecting its board. The original unread view was restored.

## Integrated candidate

Combine recency (#1847), Feed actions (#1848), rich highlighting and capacity (#1849), and immediate scheduled root publication (#1850). All new tests retain existing signed scope and the established scheduler, file storage, CPU safeguards, release serialization and rollback. No AI, new model, training, third-party GIF/cloud integrations, new scheduled job, or new per-row reads. No permission expansion. All three SQL candidates remain unapplied until exact combined validation and guarded preflight. 
