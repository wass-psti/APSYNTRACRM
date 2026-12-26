# CP-DB-CPU-22B: application-defined serialization-code audit

Read-only production catalog inspection following the two column-description corrections. 124 remaining routines contained 191 explicit `40001` literals. The previous incident was confirmed on actual PostgREST 14.5: application-defined serialization failures caused approximately 947 rollbacks/s; replacing two specific persistent conflicts with `PT409` resolved the storm. [Supabase incident reference](https://supabase.com/kb/troubleshooting/high-cpu-and-infinite-transaction-retries-when-using-custom-error-codes-in-rpc-functions-77326b).

## Prioritization

- Only the Tool Traceability activity and export snapshot routines are declared STABLE. Both contain a defensive count-versus-JSON check inside one stable statement snapshot, not stale client revision input. Neither had a successful authenticated call recorded in available pg_stat_statements nor an edge call in the audited 24 hours. Native source search found historical migrations but not active frontend RPC calls. No change justified.
- `fueltrack_v3_assert_link` is a volatile guard called inside mutation workflows, not a recurring standalone read: zero direct edge calls.
- Successfully recorded authenticated calls since the pg_stat_statements reset (2026-12-11): FuelTrans station save 54, Board group lifecycle 35, Board schema mutation 26, Fund Tracker filing status 23, TimeTracker attendance admin mutation 21, Fund Tracker edit CAS 14, Board group CAS 13, Board group operations 11. These counters exclude failed requests and do not establish HTTP request frequencies independently.
- `wm_r143_group_lifecycle_v2` is selected alone because its three explicit stale group/recovery/item-count predicates cannot be repaired by retrying the same client input. Existing team and recovery-history client wrappers propagate HTTP conflicts without depending on SQLSTATE 40001. Archive/trash/restore remain the same signed and locked mutations, each with one audit row. New error `PT409` is scoped to those three checks. Broader Board schema, FuelTrans and financial mutation contracts require separate compatibility and signed tests.
- `private.mrh_fx_insert` raises “Retry snapshot capture”; the retry semantics are ambiguous and must be investigated independently. Other domain conflicts are not automatically eligible for replacement. Preserve real PostgreSQL serialization failures and any intentionally retryable behavior.

## Catalog inventory

The table lists routine signatures observed in production, volatility (S stable / V volatile), and literal counts. Private helpers and trigger routines may run indirectly through public RPCs. This inventory does **not** authorize or certify wholesale conversion; each family needs exact body, client contract, and stale/no-write/persistence checks.

|Family|Routines|
|---|---:|
|charter_|1|
|employee_evaluation_|8|
|fm1_|8|
|frt_|9|
|fueltrack_|6|
|fueltrans_|4|
|material_|7|
|mrh_|1|
|order_intake_|7|
|other|4|
|timetracker_|12|
|tl03_|1|
|tool_traceability_|15|
|toolbox_issues_|4|
|tradelink_|2|
|tt_|3|
|wm_|28|
|ws02d_|3|
|ws11_|1|

### charter_ (1)

- `public.charter_dispatch(p_workspace_id uuid, p_path text, p_method text, p_body jsonb)` — V, 2 line(s) containing 40001; public RPC

### employee_evaluation_ (8)

- `public.employee_evaluation_assign_department_v1(p_workspace_id uuid, p_employee_id uuid, p_expected_revision bigint, p_department_id text)` — V, 1 line(s) containing 40001; public RPC
- `public.employee_evaluation_link_personnel_v1(p_workspace_id uuid, p_person_id uuid, p_employee_id uuid, p_expected_revision bigint)` — V, 1 line(s) containing 40001; public RPC
- `public.employee_evaluation_linked_lifecycle_v1(p_workspace_id uuid, p_employee_id uuid, p_expected_revision bigint, p_active boolean)` — V, 2 line(s) containing 40001; public RPC
- `public.employee_evaluation_review_transition(p_evaluation_id uuid, p_target_status text, p_review_comment text, p_expected_revision bigint)` — V, 2 line(s) containing 40001; public RPC
- `public.employee_evaluation_save(p_input jsonb)` — V, 1 line(s) containing 40001; public RPC
- `public.employee_evaluation_save_v3(p_input jsonb)` — V, 2 line(s) containing 40001; public RPC
- `public.employee_evaluation_update_employee(p_id uuid, p_patch jsonb)` — V, 2 line(s) containing 40001; public RPC
- `public.employee_evaluation_update_settings(p_patch jsonb)` — V, 2 line(s) containing 40001; public RPC

### fm1_ (8)

- `private.fm1_add_conversation_impl(p_workspace_id uuid, p_ticket_id uuid, p_expected_revision bigint, p_visibility text, p_body text, p_idempotency_key uuid)` — V, 1 line(s) containing 40001; private helper
- `private.fm1_assign_ticket_impl(p_workspace_id uuid, p_ticket_id uuid, p_expected_revision bigint, p_assignee_id uuid, p_idempotency_key uuid)` — V, 1 line(s) containing 40001; private helper
- `private.fm1_end_hold_impl(p_workspace_id uuid, p_hold_id uuid, p_end_reason text, p_idempotency_key uuid)` — V, 1 line(s) containing 40001; private helper
- `private.fm1_record_milestone_impl(p_workspace_id uuid, p_ticket_id uuid, p_expected_revision bigint, p_metric text, p_channel text, p_evidence text, p_idempotency_key uuid, p_human_confirmed boolean, p_client_operator text, p_occurred_at timestamp with time zone)` — V, 1 line(s) containing 40001; private helper
- `private.fm1_record_priority_impl(p_workspace_id uuid, p_ticket_id uuid, p_expected_revision bigint, p_requested_priority text, p_effective_priority text, p_confirmed_priority text, p_reason text, p_idempotency_key uuid)` — V, 1 line(s) containing 40001; private helper
- `private.fm1_transition_ticket_impl(p_workspace_id uuid, p_ticket_id uuid, p_expected_revision bigint, p_next_status text, p_reason text, p_idempotency_key uuid, p_client_operator text, p_evidence text)` — V, 1 line(s) containing 40001; private helper
- `private.fm1_update_ticket_impl(p_workspace_id uuid, p_ticket_id uuid, p_expected_revision bigint, p_requester_name text, p_callback_number text, p_subject text, p_description text, p_production_impact text, p_production_stopped boolean, p_safety_concern boolean, p_asset_reference text, p_idempotency_key uuid)` — V, 1 line(s) containing 40001; private helper
- `private.fm1_validate_hold_impl(p_workspace_id uuid, p_hold_id uuid, p_decision text, p_evidence text, p_remote_and_guided_diagnosis_blocked boolean, p_idempotency_key uuid)` — V, 1 line(s) containing 40001; private helper

### frt_ (9)

- `private.frt_submit_liquidation_v2_legacy(p_workspace_id uuid, p_request_id uuid, p_payload jsonb)` — V, 3 line(s) containing 40001; private helper
- `public.frt_assign_request_person(p_workspace_id uuid, p_request_id uuid, p_expected_assignee_id uuid, p_assignee_id uuid)` — V, 1 line(s) containing 40001; public RPC
- `public.frt_correct_request_payee_cas(p_workspace_id uuid, p_request_id uuid, p_expected_payee text, p_next_payee text)` — V, 1 line(s) containing 40001; public RPC
- `public.frt_edit_request_cas(p_workspace_id uuid, p_request_id uuid, p_company text, p_expected_revision timestamp with time zone, p_payload jsonb)` — V, 1 line(s) containing 40001; public RPC
- `public.frt_save_request_accounting_lines(p_workspace_id uuid, p_request_id uuid, p_expected_revision bigint, p_lines jsonb)` — V, 1 line(s) containing 40001; public RPC
- `public.frt_set_recipient_qr(p_workspace_id uuid, p_company text, p_recipient_id uuid, p_expected_path text, p_next_path text)` — V, 1 line(s) containing 40001; public RPC
- `public.frt_set_request_filing_status(p_workspace_id uuid, p_request_id uuid, p_company text, p_expected_status text, p_next_status text)` — V, 1 line(s) containing 40001; public RPC
- `public.frt_submit_liquidation_v2(p_workspace_id uuid, p_request_id uuid, p_payload jsonb)` — V, 5 line(s) containing 40001; public RPC
- `public.frt_update_request_date_cas(p_workspace_id uuid, p_request_id uuid, p_expected_date date, p_next_date date)` — V, 1 line(s) containing 40001; public RPC

### fueltrack_ (6)

- `public.fueltrack_v3_assert_link(p_board_id uuid, p_request_id uuid, p_item_id uuid)` — V, 1 line(s) containing 40001; public RPC
- `public.fueltrack_v3_complete(p_board_id uuid, p_request_id uuid, p_expected_revision bigint, p_actual_amount numeric, p_fuel_liters numeric, p_receipt_number text)` — V, 2 line(s) containing 40001; public RPC
- `public.fueltrack_v3_decide(p_board_id uuid, p_request_id uuid, p_expected_revision bigint, p_decision text, p_reason text)` — V, 1 line(s) containing 40001; public RPC
- `public.fueltrack_v3_delete_requests(p_board_id uuid, p_request_ids uuid[])` — V, 2 line(s) containing 40001; public RPC
- `public.fueltrack_v3_guard_link_transition()` — V, 1 line(s) containing 40001; trigger
- `public.fueltrack_v3_mark_refueled(p_board_id uuid, p_request_id uuid, p_expected_revision bigint)` — V, 1 line(s) containing 40001; public RPC

### fueltrans_ (4)

- `public.fueltrans_downtime_rates_save_v1(p_workspace_id uuid, p_rates jsonb, p_expected_revision integer)` — V, 1 line(s) containing 40001; public RPC
- `public.fueltrans_station_delete_v1(p_workspace_id uuid, p_station_id uuid, p_expected_revision integer)` — V, 1 line(s) containing 40001; public RPC
- `public.fueltrans_station_save_v1(p_workspace_id uuid, p_station jsonb, p_expected_revision integer)` — V, 1 line(s) containing 40001; public RPC
- `public.fueltrans_station_variables_save_v1(p_workspace_id uuid, p_variables jsonb, p_expected_revision integer)` — V, 1 line(s) containing 40001; public RPC

### material_ (7)

- `public.material_request_hub_approve_request(p_workspace_id uuid, p_request_id text, p_expected_version bigint)` — V, 1 line(s) containing 40001; public RPC
- `public.material_request_hub_reject_request(p_workspace_id uuid, p_request_id text, p_reason text, p_expected_version bigint)` — V, 1 line(s) containing 40001; public RPC
- `public.material_request_hub_release_request(p_workspace_id uuid, p_request_id text, p_expected_version bigint)` — V, 1 line(s) containing 40001; public RPC
- `public.material_request_hub_update_request(p_workspace_id uuid, p_request_id text, p_fields jsonb, p_expected_version bigint)` — V, 1 line(s) containing 40001; public RPC
- `public.material_tracker_import_commit(p_workspace_id uuid, p_rows jsonb, p_mode text, p_expected_fingerprint text)` — V, 1 line(s) containing 40001; public RPC
- `public.material_tracker_import_materials(p_workspace_id uuid, p_rows jsonb, p_expected_snapshot text, p_dry_run boolean)` — V, 1 line(s) containing 40001; public RPC
- `public.material_tracker_put_user_state(p_workspace_id uuid, p_state_key text, p_value jsonb, p_expected_revision bigint)` — V, 1 line(s) containing 40001; public RPC

### mrh_ (1)

- `private.mrh_fx_insert(p_workspace uuid, p_item uuid, p_kind text, p_usd numeric, p_eur numeric, p_provider text, p_ref text, p_observed timestamp with time zone, p_retrieved timestamp with time zone, p_usd_rev bigint, p_eur_rev bigint)` — V, 1 line(s) containing 40001; private helper

### order_intake_ (7)

- `public.order_intake_archive(p_id uuid, p_expected_revision integer)` — V, 2 line(s) containing 40001; public RPC
- `public.order_intake_bind_recipient(p_id uuid, p_kind text, p_recipient uuid, p_expected_revision integer)` — V, 1 line(s) containing 40001; public RPC
- `public.order_intake_legacy_change(p_id uuid, p_expected_revision integer, p_action text, p_status text)` — V, 1 line(s) containing 40001; public RPC
- `public.order_intake_legacy_update_details(p_id uuid, p_expected_revision integer, p_patch jsonb)` — V, 1 line(s) containing 40001; public RPC
- `public.order_intake_restore(p_id uuid, p_expected_revision integer)` — V, 2 line(s) containing 40001; public RPC
- `public.order_intake_update_details(p_id uuid, p_patch jsonb, p_expected_revision integer)` — V, 2 line(s) containing 40001; public RPC
- `public.order_intake_update_status(p_id uuid, p_status text, p_expected_revision integer)` — V, 2 line(s) containing 40001; public RPC

### other (4)

- `public.commit_fueltrack_requests_with_activity(p_value text, p_expected_revision bigint, p_event_id text, p_event_type text, p_title text, p_message text, p_request_id text, p_payload jsonb)` — V, 1 line(s) containing 40001; public RPC
- `public.delete_module_state(p_module_id text, p_state_key text, p_scope text, p_expected_revision bigint)` — V, 1 line(s) containing 40001; public RPC
- `public.put_module_state(p_module_id text, p_state_key text, p_value text, p_scope text, p_expected_revision bigint)` — V, 1 line(s) containing 40001; public RPC
- `public.set_own_profile_avatar(p_avatar_path text, p_expected_avatar_path text)` — V, 1 line(s) containing 40001; public RPC

### timetracker_ (12)

- `public.timetracker_attendance_admin_clock_out(p_board_id uuid, p_record_id uuid, p_clock_out_at timestamp with time zone, p_reason text, p_expected_revision bigint)` — V, 1 line(s) containing 40001; public RPC
- `public.timetracker_attendance_admin_create(p_board_id uuid, p_employee_id uuid, p_clock_in_at timestamp with time zone, p_location text, p_work_note text, p_reason text, p_expected_revision bigint)` — V, 1 line(s) containing 40001; public RPC
- `public.timetracker_attendance_admin_create_historical(p_board_id uuid, p_employee_id uuid, p_attendance_day date, p_clock_in_at timestamp with time zone, p_clock_out_at timestamp with time zone, p_clock_out_mode text, p_location text, p_work_note text, p_reason text, p_expected_revision bigint, p_request_id uuid)` — V, 1 line(s) containing 40001; public RPC
- `public.timetracker_attendance_admin_mutate(p_board_id uuid, p_action text, p_record_ids text[], p_patch jsonb, p_reason text, p_expected_revision bigint)` — V, 1 line(s) containing 40001; public RPC
- `public.timetracker_auto_clockout_complete(p_board_id uuid, p_record_id uuid, p_geo jsonb)` — V, 1 line(s) containing 40001; public RPC
- `public.timetracker_department_catalog_mutate(p_board_id uuid, p_action text, p_department_id uuid, p_name text, p_expected_revision bigint, p_expected_count integer)` — V, 2 line(s) containing 40001; public RPC
- `public.timetracker_ojt_admin_mutate(p_board_id uuid, p_record_id uuid, p_action text, p_patch jsonb, p_reason text, p_expected_revision bigint)` — V, 1 line(s) containing 40001; public RPC
- `public.timetracker_ojt_decide_ot(p_board_id uuid, p_request_id uuid, p_expected_status text, p_expected_at timestamp with time zone, p_decision text)` — V, 1 line(s) containing 40001; public RPC
- `public.timetracker_ojt_delete_ot(p_board_id uuid, p_request_id uuid, p_expected_status text)` — V, 1 line(s) containing 40001; public RPC
- `public.timetracker_ojt_edit_ot(p_board_id uuid, p_request_id uuid, p_expected_status text, p_minutes integer, p_reason text)` — V, 1 line(s) containing 40001; public RPC
- `public.timetracker_ojt_late_rule_set(p_board_id uuid, p_intern_id uuid, p_expected_rule text, p_rule text, p_reason text)` — V, 1 line(s) containing 40001; public RPC
- `public.timetracker_ojt_note_correct(p_board_id uuid, p_record_id uuid, p_expected_revision bigint, p_note text, p_reason text)` — V, 1 line(s) containing 40001; public RPC

### tl03_ (1)

- `private.tl03_documents_bulk_action(p_board_id uuid, p_action text, p_rows jsonb)` — V, 4 line(s) containing 40001; private helper

### tool_traceability_ (15)

- `public.tool_traceability_activity_snapshot_v1(p_workspace_id uuid, p_query text, p_group text)` — S, 1 line(s) containing 40001; public RPC
- `public.tool_traceability_export_snapshot_v1(p_workspace_id uuid, p_kind text, p_search text, p_status text)` — S, 1 line(s) containing 40001; public RPC
- `public.tool_traceability_inventory_set_stock_v2(p_workspace_id uuid, p_tool_id text, p_quantity integer, p_expected_version bigint)` — V, 1 line(s) containing 40001; public RPC
- `public.tool_traceability_notification_set_seen_v2(p_workspace_id uuid, p_notification_id uuid)` — V, 1 line(s) containing 40001; public RPC
- `public.tool_traceability_partial_return_v1(p_workspace_id uuid, p_request_id text, p_tool_ids jsonb, p_expected_version bigint, p_return_date date)` — V, 3 line(s) containing 40001; public RPC
- `public.tool_traceability_personnel_manage_v2(p_workspace_id uuid, p_person_id text, p_name text, p_person_role text, p_team text, p_active boolean, p_expected_version bigint)` — V, 1 line(s) containing 40001; public RPC
- `public.tool_traceability_release_inspected_v1(p_workspace_id uuid, p_tool_id text, p_expected_tool_version bigint)` — V, 2 line(s) containing 40001; public RPC
- `public.tool_traceability_report_defect_v1(p_workspace_id uuid, p_tool_id text, p_note text, p_expected_tool_version bigint)` — V, 2 line(s) containing 40001; public RPC
- `public.tool_traceability_resolve_defect_v1(p_workspace_id uuid, p_defect_id uuid, p_note text, p_expected_version bigint)` — V, 1 line(s) containing 40001; public RPC
- `public.tool_traceability_roles_bulk_update_v1(p_workspace_id uuid, p_assignments jsonb)` — V, 1 line(s) containing 40001; public RPC
- `public.tool_traceability_roles_update_v2(p_workspace_id uuid, p_user_id uuid, p_role text, p_enabled boolean, p_expected_updated_at timestamp with time zone)` — V, 3 line(s) containing 40001; public RPC
- `public.tool_traceability_set_team_v1(p_workspace_id uuid, p_request_id text, p_leader_id text, p_member_ids jsonb, p_expected_version bigint)` — V, 1 line(s) containing 40001; public RPC
- `public.tool_traceability_set_team_v2(p_workspace_id uuid, p_request_id text, p_leader_id text, p_member_ids jsonb, p_expected_version bigint)` — V, 1 line(s) containing 40001; public RPC
- `public.tool_traceability_state_put(p_workspace_id uuid, p_key text, p_value jsonb, p_version bigint)` — V, 1 line(s) containing 40001; public RPC
- `public.tool_traceability_update_request(p_workspace_id uuid, p_request_id text, p_updates jsonb, p_expected_version bigint)` — V, 3 line(s) containing 40001; public RPC

### toolbox_issues_ (4)

- `public.toolbox_issues_state_put(p_workspace_id uuid, p_key text, p_value text, p_previous_version bigint)` — V, 1 line(s) containing 40001; public RPC
- `public.toolbox_issues_timer_start(p_workspace_id uuid, p_issue_id text, p_expected_version bigint)` — V, 1 line(s) containing 40001; public RPC
- `public.toolbox_issues_timer_stop(p_workspace_id uuid, p_issue_id text, p_expected_version bigint)` — V, 1 line(s) containing 40001; public RPC
- `public.toolbox_issues_update_issue(p_workspace_id uuid, p_issue_id text, p_updates jsonb, p_expected_version bigint)` — V, 1 line(s) containing 40001; public RPC

### tradelink_ (2)

- `public.tradelink_asset_write(p_vendor_id text, p_kind text, p_image_data text, p_expected_revision bigint)` — V, 1 line(s) containing 40001; public RPC
- `public.tradelink_cleanup_reference_write_guard()` — V, 1 line(s) containing 40001; trigger

### tt_ (3)

- `private.tt_activate_isolated_auto_clockout(p_day date, p_expected_open integer)` — V, 1 line(s) containing 40001; private helper
- `private.tt_auto_clockout_project(p_board_id uuid, p_workspace_id uuid, p_employee_id uuid, p_record jsonb, p_revision bigint)` — V, 1 line(s) containing 40001; private helper
- `private.tt_board_projection_upsert(p_board_id uuid, p_workspace_id uuid, p_employee_id uuid, p_record jsonb, p_revision bigint, p_action text)` — V, 2 line(s) containing 40001; private helper

### wm_ (28)

- `private.wm_board_update_mentions_commit_v1(p_board_id uuid, p_update_id bigint, p_reply_id uuid, p_recipients uuid[], p_replay boolean)` — V, 1 line(s) containing 40001; private helper
- `private.wm_board_update_prevent_deleted_replay_v1()` — V, 1 line(s) containing 40001; trigger
- `public.wm_board_bulk_mutate(p_board_id uuid, p_action text, p_rows jsonb)` — V, 2 line(s) containing 40001; public RPC
- `public.wm_board_file_comment_mutate_v1(p_board_id uuid, p_item_id uuid, p_file_id uuid, p_request_id uuid, p_action text, p_data jsonb)` — V, 3 line(s) containing 40001; public RPC
- `public.wm_board_file_comment_mutate_v2(p_board_id uuid, p_item_id uuid, p_file_id uuid, p_request_id uuid, p_action text, p_data jsonb)` — V, 4 line(s) containing 40001; public RPC
- `public.wm_board_group_cas(p_board_id uuid, p_group_id uuid, p_expected_updated_at timestamp with time zone, p_action text, p_title text)` — V, 1 line(s) containing 40001; public RPC
- `public.wm_board_item_update_checklist_v1(p_board_id uuid, p_item_id uuid, p_update_id bigint, p_expected_updated_at timestamp with time zone, p_path integer[], p_checked boolean)` — V, 1 line(s) containing 40001; public RPC
- `public.wm_board_item_update_post_files_v1(p_board_id uuid, p_item_id uuid, p_body text, p_rich_content jsonb, p_request_id uuid, p_files jsonb)` — V, 2 line(s) containing 40001; public RPC
- `public.wm_board_item_upload_files_v1(p_board_id uuid, p_item_id uuid, p_request_id uuid, p_files jsonb)` — V, 4 line(s) containing 40001; public RPC
- `public.wm_board_schema_mutate(p_board_id uuid, p_expected_updated_at timestamp with time zone, p_action text, p_column_id uuid, p_name text, p_data_type text, p_config jsonb, p_visible boolean, p_confirm_delete boolean)` — V, 1 line(s) containing 40001; public RPC
- `public.wm_board_subitems_mutate_v1(p_board_id uuid, p_parent_id uuid, p_action text, p_id uuid, p_expected_updated_at timestamp with time zone, p_patch jsonb)` — V, 1 line(s) containing 40001; public RPC
- `public.wm_board_ui_save(p_board_id uuid, p_expected_revision bigint, p_primary_label text, p_tabs jsonb, p_column_labels jsonb)` — V, 2 line(s) containing 40001; public RPC
- `public.wm_board_update_manage_v1(p_board_id uuid, p_item_id uuid, p_update_id bigint, p_action text, p_expected_updated_at timestamp with time zone, p_body text, p_rich_content jsonb, p_desired boolean)` — V, 2 line(s) containing 40001; public RPC
- `public.wm_board_update_post_mentions_v1(p_board_id uuid, p_item_id uuid, p_request_id uuid, p_body text, p_rich_content jsonb, p_files jsonb, p_recipients uuid[])` — V, 1 line(s) containing 40001; public RPC
- `public.wm_board_update_reply_post_v1(p_board_id uuid, p_item_id uuid, p_update_id bigint, p_request_id uuid, p_body text)` — V, 1 line(s) containing 40001; public RPC
- `public.wm_board_update_reply_rich_v1(p_board_id uuid, p_item_id uuid, p_update_id bigint, p_request_id uuid, p_body text, p_rich_content jsonb, p_files jsonb, p_recipients uuid[], p_teams uuid[])` — V, 2 line(s) containing 40001; public RPC
- `public.wm_board_update_reply_schedule_v1(p_workspace_id uuid, p_action text, p_id uuid, p_board_id uuid, p_item_id uuid, p_kind text, p_due_at timestamp with time zone, p_body text, p_rich_content jsonb, p_recipients uuid[], p_update_id bigint, p_expected_revision bigint, p_files jsonb, p_teams uuid[])` — V, 4 line(s) containing 40001; public RPC
- `public.wm_board_update_schedule_media_v1(p_workspace_id uuid, p_action text, p_id uuid, p_board_id uuid, p_item_id uuid, p_kind text, p_due_at timestamp with time zone, p_body text, p_rich_content jsonb, p_recipients uuid[], p_update_id bigint, p_expected_revision bigint, p_files jsonb)` — V, 4 line(s) containing 40001; public RPC
- `public.wm_board_update_schedule_v1(p_workspace_id uuid, p_action text, p_id uuid, p_board_id uuid, p_item_id uuid, p_kind text, p_due_at timestamp with time zone, p_body text, p_rich_content jsonb, p_recipients uuid[], p_update_id bigint, p_expected_revision bigint)` — V, 4 line(s) containing 40001; public RPC
- `public.wm_delete_board_column_recoverable(p_board_id uuid, p_column_id uuid, p_expected_updated_at timestamp with time zone, p_expected_value_count integer, p_confirmation text)` — V, 4 line(s) containing 40001; public RPC
- `public.wm_group_operation_v1(p_board_id uuid, p_group_id uuid, p_expected_updated_at timestamp with time zone, p_action text, p_destination_id uuid)` — V, 1 line(s) containing 40001; public RPC
- `public.wm_import_board_items_atomic(p_board_id uuid, p_expected_updated_at timestamp with time zone, p_rows jsonb)` — V, 6 line(s) containing 40001; public RPC
- `public.wm_r142_group_appearance_v1(p_board_id uuid, p_group_id uuid, p_expected_updated_at timestamp with time zone, p_title text, p_accent_color text)` — V, 1 line(s) containing 40001; public RPC
- `public.wm_r143_empty_group_lifecycle_v1(p_workspace_id uuid, p_board_id uuid, p_group_id uuid, p_expected_updated_at timestamp with time zone, p_action text)` — V, 3 line(s) containing 40001; public RPC
- `public.wm_r143_group_lifecycle_v2(p_workspace_id uuid, p_board_id uuid, p_group_id uuid, p_expected_updated_at timestamp with time zone, p_action text, p_expected_item_count bigint)` — V, 3 line(s) containing 40001; public RPC
- `public.wm_restore_board_column_recoverable(p_board_id uuid, p_deletion_id uuid, p_expected_updated_at timestamp with time zone)` — V, 2 line(s) containing 40001; public RPC
- `public.wm_ws01_create(p_name text, p_privacy text, p_request_id uuid)` — V, 1 line(s) containing 40001; public RPC
- `public.wm_ws01_select(p_workspace_id uuid, p_expected_workspace_id uuid)` — V, 1 line(s) containing 40001; public RPC

### ws02d_ (3)

- `private.ws02d_delivery_prepare(p_workspace uuid, p_invitation uuid, p_request uuid)` — V, 1 line(s) containing 40001; private helper
- `private.ws02d_delivery_record(p_workspace uuid, p_invitation uuid, p_outcome text, p_provider_id text)` — V, 2 line(s) containing 40001; private helper
- `private.ws02d_issue(p_workspace uuid, p_email text, p_role text, p_request_id uuid)` — V, 1 line(s) containing 40001; private helper

### ws11_ (1)

- `private.ws11_revoke_invitation(p_workspace uuid, p_invitation uuid)` — V, 1 line(s) containing 40001; private helper

## Acceptance

For each subsequent independently authorized family: exact installed body guard; retain permission checks and all business conditions; test with matching PostgREST 14.x, valid signed requests, stale requests returning HTTP 409 promptly without writes, unchanged granted access and one normal write; verify no continuing rollback storm. The selected group lifecycle candidate is staged only, not activated.
