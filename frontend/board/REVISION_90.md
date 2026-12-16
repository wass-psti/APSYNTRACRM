# Revision 90 — Quick and Advanced board filters

Apply after Revision 89. Replace files at their existing relative paths.

- Filter text opens Quick filters; chevron opens Advanced filters. Switch between panels using the footer. No AI filter.
- Quick filters use actual loaded authorized values and groups; same-column selections combine with OR, different columns with AND. Advanced rules use AND/OR within each group and AND between groups. Quick and advanced criteria remain active together until cleared. Clear all resets both modes. The counter counts selected quick values and complete advanced rules.
- Time buckets (where a time column is actually exposed by the board schema): Early Morning 00:00–05:59, Morning 06:00–11:59, Afternoon 12:00–17:59, Night 18:00–23:59. These cutoffs are an implementation choice, not verified Monday.com definitions.
- Filters compose with existing search, person, status, sorting and grouping. Excel export evaluates the same filters against a fresh authorized board response. No data mutations.
- Save as new view is disabled: shared view persistence has not been implemented. Advanced selectors use native controls; time/formula/subitem types not exposed by the ordinary-board schema cannot be manufactured. Advanced text conditions apply on change. Up to 100 distinct quick values per column, initially 10 with Show more; 20 advanced rules per group and 10 groups. Counts describe loaded records when pagination is incomplete.
- Tests: 47 targeted Node tests passed; isolated Chromium fixture with source renderers, CSS and CSP passed desktop/mobile layout, switching, selecting, clearing, adding filters and groups and horizontal scroll retention. Live CRM and complete build not tested. No migration/dependency changes.
