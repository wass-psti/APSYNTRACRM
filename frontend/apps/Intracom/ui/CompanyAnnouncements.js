import { createElement as h, useEffect, useState } from "react";
import {
  Badge,
  Button,
  EmptyState,
  FormField,
  Icon,
  LoadingState,
  PageHeader,
  SurfaceCard,
} from "./components.js";
import "./company-hub.css";

const EMPTY_FORM = {
  title: "",
  body: "",
  category: "General",
  priority: "Normal",
  status: "published",
  requiresAcknowledgement: false,
};

function formatDate(value) {
  if (!value) return "Not published";
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function AnnouncementFormField({ id, label, value, onChange, type = "text", required = false, rows }) {
  return h(
    FormField,
    { id, label },
    type === "textarea"
      ? h("textarea", {
          id,
          name: id,
          value: value ?? "",
          rows: rows || 5,
          required,
          onChange: (event) => onChange(event.target.value),
        })
      : h("input", {
          id,
          name: id,
          type,
          value: value ?? "",
          required,
          onChange: (event) => onChange(event.target.value),
        }),
  );
}

export function CompanyAnnouncements({ repository, refreshKey = 0, onNotice = () => {} }) {
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState("all");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  async function loadAnnouncements() {
    setLoading(true);
    setError("");
    try {
      const result = await repository.loadAnnouncements({ status, limit: 100, offset: 0 });
      setItems(result.items);
    } catch (requestError) {
      setError(requestError?.message || "Announcements could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const result = await repository.loadAnnouncements({ status, limit: 100, offset: 0 });
        if (!cancelled) setItems(result.items);
      } catch (requestError) {
        if (!cancelled) setError(requestError?.message || "Announcements could not be loaded.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [repository, status, refreshKey]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
    setError("");
  }

  function openEdit(item) {
    setEditing(item);
    setForm({
      title: item.title,
      body: item.body,
      category: item.category,
      priority: item.priority,
      status: item.status,
      requiresAcknowledgement: item.requiresAcknowledgement,
    });
    setFormOpen(true);
    setError("");
  }

  function closeForm() {
    setFormOpen(false);
    setEditing(null);
    setForm(EMPTY_FORM);
  }

  function updateForm(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function saveAnnouncement(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const record = {
        title: form.title.trim(),
        body: form.body.trim(),
        category: form.category.trim() || "General",
        priority: form.priority,
        requiresAcknowledgement: form.requiresAcknowledgement,
      };
      if (!editing) record.status = form.status;
      await repository.submitAnnouncement({
        announcementId: editing?.id ?? null,
        expectedVersion: editing?.version ?? null,
        action: editing ? "edit" : "create",
        record,
      });
      closeForm();
      await loadAnnouncements();
      onNotice(editing ? "Announcement updated." : "Announcement saved.");
    } catch (requestError) {
      setError(requestError?.message || "Announcement could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function changeAnnouncement(item, action) {
    setBusy(true);
    setError("");
    try {
      await repository.submitAnnouncement({
        announcementId: item.id,
        expectedVersion: item.version,
        action,
        record: {},
      });
      await loadAnnouncements();
      onNotice(
        action === "archive" ? "Announcement archived." :
        action === "restore" ? "Announcement restored." :
        action === "publish" ? "Announcement published." :
        item.pinned ? "Announcement unpinned." : "Announcement pinned.",
      );
    } catch (requestError) {
      setError(requestError?.message || "Announcement could not be updated.");
    } finally {
      setBusy(false);
    }
  }

  async function markRead(item) {
    setBusy(true);
    setError("");
    try {
      await repository.markAnnouncementRead(item.id, {
        acknowledge: item.requiresAcknowledgement,
      });
      await loadAnnouncements();
      onNotice(item.requiresAcknowledgement ? "Announcement acknowledged." : "Announcement marked as read.");
    } catch (requestError) {
      setError(requestError?.message || "Announcement read state could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  const publishedItems = items.filter((item) => item.status === "published");
  const unreadCount = publishedItems.filter((item) => !item.readAt).length;
  const pendingAcknowledgements = publishedItems.filter(
    (item) => item.requiresAcknowledgement && !item.acknowledgedAt,
  ).length;

  return h(
    "div",
    { className: "ic-hub-page" },
    h(PageHeader, {
      eyebrow: "INTRACOM / COMPANY UPDATES",
      title: "Company Announcements",
      description: "Publish company updates, keep important notices visible and record employee acknowledgements.",
      actions: h(
        Button,
        { variant: "primary", onClick: openCreate, disabled: busy },
        h(Icon, { name: "plus", size: 16 }),
        "New announcement",
      ),
    }),
    h(
      "div",
      { className: "ic-hub-stats" },
      h("div", { className: "ic-hub-stat" },
        h("span", null, "Published"),
        h("strong", null, String(publishedItems.length)),
      ),
      h("div", { className: "ic-hub-stat" },
        h("span", null, "Unread"),
        h("strong", null, String(unreadCount)),
      ),
      h("div", { className: "ic-hub-stat" },
        h("span", null, "Acknowledgement due"),
        h("strong", null, String(pendingAcknowledgements)),
      ),
    ),
    formOpen
      ? h(
          SurfaceCard,
          {
            title: editing ? "Edit announcement" : "Create announcement",
            description: "Announcements are stored in the native INTRACOM database.",
            actions: h(Button, { variant: "ghost", onClick: closeForm, disabled: busy }, "Cancel"),
          },
          h(
            "form",
            { className: "ic-hub-form", onSubmit: saveAnnouncement },
            h(AnnouncementFormField, {
              id: "ic-announcement-title",
              label: "Title",
              value: form.title,
              required: true,
              onChange: (value) => updateForm("title", value),
            }),
            h(
              "div",
              { className: "ic-hub-form-grid" },
              h(AnnouncementFormField, {
                id: "ic-announcement-category",
                label: "Category",
                value: form.category,
                onChange: (value) => updateForm("category", value),
              }),
              h(
                FormField,
                { id: "ic-announcement-priority", label: "Priority" },
                h(
                  "select",
                  {
                    id: "ic-announcement-priority",
                    value: form.priority,
                    onChange: (event) => updateForm("priority", event.target.value),
                  },
                  ["Normal", "Important", "Urgent"].map((value) =>
                    h("option", { key: value, value }, value),
                  ),
                ),
              ),
            ),
            h(AnnouncementFormField, {
              id: "ic-announcement-body",
              label: "Announcement",
              value: form.body,
              type: "textarea",
              rows: 6,
              required: true,
              onChange: (value) => updateForm("body", value),
            }),
            !editing
              ? h(
                  FormField,
                  { id: "ic-announcement-status", label: "Save as" },
                  h(
                    "select",
                    {
                      id: "ic-announcement-status",
                      value: form.status,
                      onChange: (event) => updateForm("status", event.target.value),
                    },
                    h("option", { value: "published" }, "Publish now"),
                    h("option", { value: "draft" }, "Draft"),
                  ),
                )
              : null,
            h(
              "label",
              { className: "ic-hub-checkbox" },
              h("input", {
                type: "checkbox",
                checked: form.requiresAcknowledgement,
                onChange: (event) => updateForm("requiresAcknowledgement", event.target.checked),
              }),
              h("span", null, "Require employees to acknowledge this announcement"),
            ),
            error ? h("p", { className: "ic-hub-error", role: "alert" }, error) : null,
            h(
              "div",
              { className: "ic-hub-actions" },
              h(Button, { type: "submit", variant: "primary", disabled: busy },
                h(Icon, { name: "check", size: 15 }),
                busy ? "Saving…" : editing ? "Save changes" : form.status === "draft" ? "Save draft" : "Publish announcement",
              ),
            ),
          ),
        )
      : null,
    h(
      SurfaceCard,
      {
        title: "Announcement feed",
        description: "Published notices, drafts and archived announcements.",
        actions: h(
          FormField,
          { id: "ic-announcement-filter", label: "Show" },
          h(
            "select",
            {
              id: "ic-announcement-filter",
              value: status,
              onChange: (event) => setStatus(event.target.value),
            },
            [
              ["all", "All announcements"],
              ["published", "Published"],
              ["draft", "Drafts"],
              ["archived", "Archived"],
            ].map(([value, label]) => h("option", { key: value, value }, label)),
          ),
        ),
      },
      loading
        ? h(LoadingState, { label: "Loading announcements…" })
        : error && !items.length
          ? h("p", { className: "ic-hub-error", role: "alert" }, error)
          : items.length
            ? h(
                "div",
                { className: "ic-hub-list" },
                items.map((item) =>
                  h(
                    "article",
                    { key: item.id, className: "ic-hub-item" },
                    h(
                      "div",
                      { className: "ic-hub-item__top" },
                      h("div", { className: "ic-hub-item__labels" },
                        h(Badge, { tone: item.priority === "Urgent" ? "danger" : item.priority === "Important" ? "warning" : "neutral" }, item.priority),
                        h(Badge, { tone: item.status === "published" ? "success" : "neutral" }, item.status),
                        item.pinned ? h(Badge, { tone: "info" }, "Pinned") : null,
                        h("span", { className: "ic-hub-muted" }, item.category),
                      ),
                      h("time", { dateTime: item.updatedAt || item.createdAt }, formatDate(item.publishedAt || item.createdAt)),
                    ),
                    h("h3", { className: "ic-hub-item__title" }, item.title),
                    h("p", { className: "ic-hub-item__body" }, item.body),
                    h(
                      "div",
                      { className: "ic-hub-item__meta" },
                      h("span", null, "Posted by " + (item.author?.name || "Workspace member")),
                      h("span", null, String(item.readCount || 0) + " read"),
                      h("span", null, String(item.acknowledgementCount || 0) + " acknowledged"),
                      item.requiresAcknowledgement ? h(Badge, { tone: item.acknowledgedAt ? "success" : "warning" }, item.acknowledgedAt ? "Acknowledged" : "Acknowledgement required") : null,
                    ),
                    h(
                      "div",
                      { className: "ic-hub-actions ic-hub-actions--wrap" },
                      item.status === "published" && (!item.readAt || (item.requiresAcknowledgement && !item.acknowledgedAt))
                        ? h(Button, { size: "small", variant: "primary", onClick: () => markRead(item), disabled: busy },
                            h(Icon, { name: item.requiresAcknowledgement ? "check" : "eye", size: 14 }),
                            item.requiresAcknowledgement ? "Acknowledge" : "Mark as read",
                          )
                        : item.status === "published"
                          ? h(Badge, { tone: "success" }, "Read")
                          : null,
                      h(Button, { size: "small", variant: "secondary", onClick: () => openEdit(item), disabled: busy },
                        h(Icon, { name: "pencil", size: 14 }), "Edit",
                      ),
                      item.status === "draft"
                        ? h(Button, { size: "small", variant: "secondary", onClick: () => changeAnnouncement(item, "publish"), disabled: busy }, "Publish")
                        : item.status === "archived"
                          ? h(Button, { size: "small", variant: "secondary", onClick: () => changeAnnouncement(item, "restore"), disabled: busy }, "Restore")
                          : h(Button, { size: "small", variant: "ghost", onClick: () => changeAnnouncement(item, "archive"), disabled: busy }, "Archive"),
                      item.status === "published"
                        ? h(Button, { size: "small", variant: "ghost", onClick: () => changeAnnouncement(item, "pin"), disabled: busy },
                            h(Icon, { name: item.pinned ? "pin-off" : "pin", size: 14 }),
                            item.pinned ? "Unpin" : "Pin",
                          )
                        : null,
                    ),
                  ),
                ),
              )
            : h(EmptyState, {
                title: "No announcements yet",
                description: "Create the first company announcement or change the feed filter.",
                action: h(Button, { variant: "secondary", onClick: openCreate }, "Create announcement"),
              }),
    ),
    error && items.length ? h("p", { className: "ic-hub-error", role: "alert" }, error) : null,
  );
}
