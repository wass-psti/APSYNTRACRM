import { createElement as h, useEffect, useState } from "react";
import {
  isPreviewableAttachment,
  validateAttachmentFile,
} from "../attachments.js";

function formatBytes(value) {
  if (value < 1024) return value + " B";
  if (value < 1024 * 1024) return (value / 1024).toFixed(1) + " KB";
  return (value / (1024 * 1024)).toFixed(1) + " MB";
}

function formatDate(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Manila",
  }).format(date);
}

export function AttachmentPanel({
  threadId,
  attachments = [],
  canUpload = false,
  service,
  onUpload,
}) {
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(null);
  const [previewBusy, setPreviewBusy] = useState("");

  useEffect(
    () => () => {
      if (preview?.url) URL.revokeObjectURL(preview.url);
    },
    [preview],
  );

  function selectFiles(event) {
    const files = Array.from(event.currentTarget.files || []);
    const accepted = [];
    const rejected = [];
    for (const file of files) {
      try {
        validateAttachmentFile(file);
        accepted.push({
          attachmentId: globalThis.crypto.randomUUID(),
          file,
        });
      } catch (fileError) {
        rejected.push(file.name + ": " + fileError.message);
      }
    }
    setSelected(accepted.slice(0, 1));
    setError(rejected.join(" "));
    event.currentTarget.value = "";
  }

  async function uploadSelected() {
    if (
      busy ||
      !canUpload ||
      !selected.length ||
      typeof onUpload !== "function"
    ) {
      return;
    }
    setBusy(true);
    setError("");
    const item = selected[0];
    try {
      await onUpload(item.file, item.attachmentId);
      setSelected([]);
    } catch (uploadError) {
      setError(uploadError?.message || "Attachment upload failed.");
    } finally {
      setBusy(false);
    }
  }

  async function downloadFile(attachment) {
    try {
      const blob = await service.download(threadId, attachment);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = attachment.fileName;
      link.rel = "noopener";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (downloadError) {
      setError(downloadError?.message || "Attachment download failed.");
    }
  }

  async function openPreview(attachment) {
    setPreviewBusy(attachment.id);
    setError("");
    try {
      const blob = await service.download(threadId, attachment);
      const url = URL.createObjectURL(blob);
      setPreview({ attachment, url });
    } catch (previewError) {
      setError(previewError?.message || "Attachment preview failed.");
    } finally {
      setPreviewBusy("");
    }
  }

  return h(
    "section",
    {
      className: "ic-attachment-panel",
      "aria-labelledby": "ic-attachment-heading",
    },
    h(
      "div",
      { className: "ic-attachment-panel__header" },
      h(
        "div",
        null,
        h("h2", { id: "ic-attachment-heading" }, "Attachments"),
        h(
          "p",
          { className: "ic-attachment-panel__hint" },
          "Files attached to this discussion.",
        ),
      ),
      h(
        "span",
        { className: "ic-attachment-panel__count" },
        String(attachments.length),
      ),
    ),
    canUpload
      ? h(
          "div",
          { className: "ic-attachment-upload" },
          h(
            "label",
            { className: "ic-attachment-file-label" },
            h("span", null, "Add a file"),
            h("input", {
              type: "file",
              "aria-label": "Choose attachment",
              onChange: selectFiles,
            }),
          ),
          selected.length
            ? h(
                "div",
                { className: "ic-attachment-pending" },
                h(
                  "span",
                  null,
                  selected[0].file.name +
                    " · " +
                    formatBytes(selected[0].file.size),
                ),
                h(
                  "button",
                  {
                    type: "button",
                    className: "ic-attachment-remove",
                    disabled: busy,
                    "aria-label": "Remove " + selected[0].file.name,
                    onClick: () => setSelected([]),
                  },
                  "Remove",
                ),
              )
            : null,
          h(
            "button",
            {
              type: "button",
              className: "ic-attachment-primary",
              disabled: busy || selected.length === 0,
              onClick: uploadSelected,
            },
            busy ? "Uploading…" : "Upload attachment",
          ),
        )
      : null,
    error
      ? h("p", { className: "ic-attachment-error", role: "alert" }, error)
      : null,
    attachments.length
      ? h(
          "ul",
          { className: "ic-attachment-list" },
          attachments.map((attachment) =>
            h(
              "li",
              { key: attachment.id, className: "ic-attachment-row" },
              h(
                "div",
                { className: "ic-attachment-row__details" },
                h(
                  "strong",
                  { className: "ic-attachment-row__name" },
                  attachment.fileName,
                ),
                h(
                  "div",
                  { className: "ic-attachment-row__meta" },
                  h("span", null, attachment.contentType),
                  h("span", null, formatBytes(attachment.sizeBytes)),
                  h("span", null, formatDate(attachment.createdAt)),
                  h(
                    "span",
                    null,
                    "Uploaded by " +
                      (attachment.uploader?.name ||
                        attachment.uploader?.displayName ||
                        "Portal member"),
                  ),
                ),
              ),
              h(
                "div",
                { className: "ic-attachment-actions" },
                isPreviewableAttachment(attachment.contentType)
                  ? h(
                      "button",
                      {
                        type: "button",
                        className: "ic-attachment-action",
                        disabled: previewBusy === attachment.id,
                        "aria-label": "Quick view " + attachment.fileName,
                        onClick: () => openPreview(attachment),
                      },
                      previewBusy === attachment.id ? "Loading…" : "Quick view",
                    )
                  : null,
                h(
                  "button",
                  {
                    type: "button",
                    className: "ic-attachment-action",
                    "aria-label": "Download " + attachment.fileName,
                    onClick: () => downloadFile(attachment),
                  },
                  "Download",
                ),
              ),
            ),
          ),
        )
      : h("p", { className: "ic-attachment-empty" }, "No attachments yet."),
    preview
      ? h(
          "div",
          {
            className: "ic-attachment-preview",
            role: "dialog",
            "aria-modal": "true",
            "aria-label": "Preview " + preview.attachment.fileName,
          },
          h(
            "div",
            { className: "ic-attachment-preview__dialog" },
            h(
              "div",
              { className: "ic-attachment-preview__header" },
              h("strong", null, preview.attachment.fileName),
              h(
                "button",
                {
                  type: "button",
                  className: "ic-attachment-action",
                  "aria-label": "Close preview",
                  onClick: () => setPreview(null),
                },
                "Close",
              ),
            ),
            h(
              "div",
              { className: "ic-attachment-preview__body" },
              preview.attachment.contentType === "application/pdf"
                ? h("iframe", {
                    src: preview.url,
                    title: "Preview " + preview.attachment.fileName,
                  })
                : h("img", {
                    src: preview.url,
                    alt: preview.attachment.fileName,
                  }),
            ),
          ),
        )
      : null,
  );
}
