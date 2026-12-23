# FM1 Ticketing and TalkBox retirement

The CRM no longer starts these applications, offers them in the sidebar or
Overview, queries their app data in Global Search, or surfaces FM1 in
Notifications. Old app links and the canonical legacy TalkBox board links
return to Overview. Application access controls no longer list these apps.

The public build excludes their standalone runtime modules. Historical source
and disposable tests remain in Git for recovery and audit. TimeTracker
continues to use the legacy shared FM1 stylesheet. Chatroom, Toolbox Briefing
in IntraCom, and all unrelated Boards retain their existing entry points.

This change does not delete the underlying migrations, records, storage,
backing Board, or membership rows. Existing backend permissions and scheduled
FM1 jobs are unchanged. The FM1 auxiliary flag is still validated as part of
the server's existing signed response, but is not exposed as a CRM app option.
