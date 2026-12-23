# IntraCom Portal sidebar navigation

Move the existing Discussion Feed, Notification Inbox, Daily Toolbox, and
Department Workspaces destinations into the CRM sidebar. Management Reports
is mirrored only when the portal's signed directory already allows it. The
inbox mirrors its existing unread badge. New Thread, thread actions, feed
filters, and subviews stay in the existing application.

On wide screens the internal navigation is hidden only while the matching
CRM group is expanded and visible. It stays in the app on tablet and phone,
or when the CRM group is collapsed, folded, or filtered by search.

The existing signed portal instance handles navigation. The original home
route and query-bearing notification/thread links still work. Bookmarks and
Back/Forward use the same scope; an unsent form, unresolved action, or denied
report route does not silently navigate. No posting permissions, notification
read state, database migration, or dependency was added.

Run the browser acceptance after the production package build:

```sh
CHROME_BIN=/path/to/chromium node scripts/cp-crm-app-sidebar-01i-browser.mjs
```
