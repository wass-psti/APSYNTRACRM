import {
  createElement as h,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  INTRACOM_ATTACHMENT_MAX_BYTES,
  validateIntracomAttachment,
} from "../attachments.js";
import { attachmentPreviewFormat } from "../../Chatroom/ui/preview-contract.ts";
import { AttachmentPreview } from "../../Chatroom/ui/attachment-preview.ts";
import "../../Chatroom/ui/styles.css";

function message(error, fallback) {
  return error instanceof Error && error.message ? error.message : fallback;
}

function formatBytes(value) {
  if (value < 1024) return value + " B";
  if (value < 1024 * 1024) return (value / 1024).toFixed(1) + " KB";
  return (value / (1024 * 1024)).toFixed(1) + " MB";
}

function previewMedia(attachment) {
  return {
    kind: "file",
    name: attachment.fileName,
    contentType: attachment.contentType,
    sizeBytes: attachment.sizeBytes,
    objectPath: attachment.objectPath,
  };
}

function supportsPreview(attachment) {
  return (
    attachmentPreviewFormat({
      kind: "file",
      name: attachment.fileName,
      contentType: attachment.contentType,
    }).kind !== "unsupported"
  );
}

export function AttachmentPanel({
  auth,
  repository,
  threadId,
  canUpload = true,
}) {
  const filePicker = useRef(null);
  const [attachments, setAttachments] = useState([]);
  const [pending, setPending] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploadingId, setUploadingId] = useState("");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function refreshAttachments() {
    const result = await repository.listAttachments(threadId);
    setAttachments(result);
    return result;
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    repository
      .listAttachments(threadId)
      .then((result) => {
        if (active) setAttachments(result);
      })
      .catch((failure) => {
        if (active) setError(message(failure, "Unable to load attachments."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [repository, threadId]);

  useEffect(
    () => () => {
      if (preview?.url) URL.revokeObjectURL(preview.url);
    },
    [preview],
  );

  function chooseFiles(event) {
    const selected = Array.from(event.target.files || []);
    event.target.value = "";
    if (!selected.length) return;
    const next = [];
    try {
      for (const file of selected) {
        validateIntracomAttachment(file);
        next.push({ id: globalThis.crypto.randomUUID(), file });
      }
      setPending((current) => [...current, ...next]);
      setError("");
      setNotice(
        next.length === 1
          ? "1 file ready to upload."
          : next.length + " files ready to upload.",
      );
    } catch (failure) {
      setError(message(failure, "Unable to select these files."));
    }
  }

  function removePending(id) {
    if (uploadingId === id) return;
    setPending((current) => current.filter((item) => item.id !== id));
  }

  async function uploadPending() {
    if (!canUpload || uploadingId || !pending.length) return;
    setError("");
    setNotice("");
    for (const item of pending) {
      setUploadingId(item.id);
      setUploadProgress(0);
      try {
        await repository.uploadAttachment(
          threadId,
          item.id,
          item.file,
          (progress) => setUploadProgress(progress),
        );
        setPending((current) => current.filter((entry) => entry.id !== item.id));
        await refreshAttachments();
        setNotice(item.file.name + " uploaded and attached.");
      } catch (failure) {
        setError(message(failure, "Unable to upload " + item.file.name + "."));
        break;
      } finally {
        setUploadingId("");
        setUploadProgress(0);
      }
    }
  }

  async function download(attachment) {
    setError("");
    try {
      const blob = await repository.downloadAttachment(attachment);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = attachment.fileName;
      anchor.rel = "noopener";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (failure) {
      setError(message(failure, "Unable to download this attachment."));
    }
  }

  async function openPreview(attachment) {
    if (!supportsPreview(attachment) || previewLoading) return;
    setPreviewLoading(attachment.id);
    setError("");
    try {
      const blob = await repository.downloadAttachment(attachment);
      const url = URL.createObjectURL(blob);
      setPreview({
        attachment,
        blob,
        url,
      });
    } catch (failure) {
      setError(message(failure, "Unable to open this preview."));
    } finally {
      setPreviewLoading("");
    }
  }

  function closePreview() {
    if (preview?.url) URL.revokeObjectURL(preview.url);
    setPreview(null);
  }

  return h(
    "section",
    {
      className: "ic-attachment-panel",
      "aria-label": "Thread attachments",
      "data-ic-attachment-thread": threadId,
    },
    h(
      "div",
      { className: "ic-attachment-toolbar" },
      h(
        "div",
        { className: "ic-attachment-summary" },
        h("strong", null, attachments.length + " attachment(s)"),
        h(
          "span",
          null,
          "Files remain available when you reopen this discussion.",
        ),
      ),
      canUpload
        ? h(
            "button",
            {
              type: "button",
              className: "ic-attachment-add",
              onClick: () => filePicker.current?.click(),
              disabled: Boolean(uploadingId),
              "aria-label": "Add Attachment",
            },
            h("span", { "aria-hidden": "true" }, "+"),
            "Add Attachment",
          )
        : null,
    ),
    canUpload
      ? h("input", {
          ref: filePicker,
          type: "file",
          multiple: true,
          hidden: true,
          "aria-label": "Choose files to attach",
          "data-ic-attachment-picker": "true",
          onChange: chooseFiles,
        })
      : null,
    pending.length
      ? h(
          "div",
          { className: "ic-attachment-pending" },
          pending.map((item) =>
            h(
              "div",
              { key: item.id, className: "ic-attachment-pending__item" },
              h(
                "span",
                null,
                item.file.name + " · " + formatBytes(item.file.size),
              ),
              uploadingId === item.id
                ? h(
                    "span",
                    { role: "status" },
                    "Uploading " + uploadProgress + "%",
                  )
                : h(
                    "button",
                    {
                      type: "button",
                      onClick: () => removePending(item.id),
                      "aria-label": "Remove " + item.file.name,
                    },
                    "Remove",
                  ),
            ),
          ),
          h(
            "div",
            { className: "ic-attachment-pending__actions" },
            h(
              "button",
              {
                type: "button",
                className: "ic-attachment-upload",
                onClick: () => void uploadPending(),
                disabled: Boolean(uploadingId),
              },
              uploadingId ? "Uploading…" : "Upload and attach",
            ),
          ),
        )
      : null,
    loading
      ? h("p", { className: "ic-attachment-muted", role: "status" }, "Loading attachments…")
      : attachments.length
        ? h(
            "ul",
            { className: "ic-attachment-list" },
            attachments.map((attachment) =>
              h(
                "li",
                {
                  key: attachment.id,
                  className: "ic-attachment-item",
                  "data-ic-attachment-id": attachment.id,
                },
                h(
                  "div",
                  { className: "ic-attachment-item__main" },
                  h("strong", null, attachment.fileName),
                  h(
                    "span",
                    null,
                    formatBytes(attachment.sizeBytes) +
                      " · " +
                      new Date(attachment.createdAt).toLocaleString(),
                  ),
                ),
                h(
                  "div",
                  { className: "ic-attachment-item__actions" },
                  supportsPreview(attachment)
                    ? h(
                        "button",
                        {
                          type: "button",
                          onClick: () => void openPreview(attachment),
                          disabled: previewLoading === attachment.id,
                        },
                        previewLoading === attachment.id
                          ? "Opening…"
                          : "Preview",
                      )
                    : null,
                  h(
                    "button",
                    {
                      type: "button",
                      onClick: () => void download(attachment),
                    },
                    "Download",
                  ),
                ),
              ),
            ),
          )
        : h(
            "p",
            { className: "ic-attachment-muted" },
            "No files attached yet.",
          ),
    !canUpload
      ? h(
          "p",
          { className: "ic-attachment-muted" },
          "This discussion is read-only. Existing attachments can still be previewed and downloaded.",
        )
      : h(
          "p",
          { className: "ic-attachment-muted" },
          "Maximum file size: " + formatBytes(INTRACOM_ATTACHMENT_MAX_BYTES) + " per file.",
        ),
    notice ? h("p", { className: "ic-attachment-success", role: "status" }, notice) : null,
    error ? h("p", { className: "ic-attachment-error", role: "alert" }, error) : null,
    preview
      ? h(AttachmentPreview, {
          media: previewMedia(preview.attachment),
          auth,
          blob: preview.blob,
          downloadUrl: preview.url,
          onClose: closePreview,
        })
      : null,
  );
}
