import {
  Download,
  Expand,
  Eye,
  FileText,
  Image as ImageIcon,
  Mic,
  Paperclip,
  Square,
  X,
} from "lucide-react";
import { isPortableImageMime } from "./portable-image-preview.ts";
import {
  createElement as h,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from "react";
import type { AuthClientPort } from "../../../react/platform/contracts.ts";
import {
  CHATROOM_MEDIA_MAX_BYTES,
  validateMediaDraft,
  type ChatroomMedia,
  type MediaDraft,
} from "./media-contract.ts";
import { downloadChatroomMedia } from "./media-service.ts";
import { AttachmentPreview } from "./attachment-preview.ts";
import {
  attachmentPreviewFormat,
  selectedImageKind,
} from "./preview-contract.ts";

type Capture = {
  recorder: MediaRecorder;
  stream: MediaStream;
  chunks: Blob[];
  bytes: number;
  cancelled: boolean;
};
type RecordingPhase = "idle" | "requesting" | "recording" | "stopping";

function message(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}
function stopStream(stream: MediaStream) {
  stream.getTracks().forEach((track) => track.stop());
}
function stopCapture(capture: Capture, cancel: boolean) {
  if (cancel) capture.cancelled = true;
  if (capture.recorder.state !== "inactive") capture.recorder.stop();
  if (cancel) stopStream(capture.stream);
}

function useDraftUrl(draft: MediaDraft | null) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!draft || draft.kind === "file") {
      setUrl("");
      return;
    }
    const objectUrl = URL.createObjectURL(draft.file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [draft]);
  return url;
}

// One layout for the pending draft and the delivered attachment.
function AttachmentLabel({
  kind,
  name,
  bytes,
}: {
  kind: MediaDraft["kind"];
  name: string;
  bytes: number;
}) {
  const Symbol =
    kind === "image" ? ImageIcon : kind === "voice" ? Mic : FileText;
  return h(
    "div",
    { className: "chatroom-attachment-label" },
    h(Symbol, { size: 19, "aria-hidden": true }),
    h(
      "span",
      null,
      h("strong", { title: name }, name),
      h(
        "small",
        null,
        bytes >= 1048576
          ? (bytes / 1048576).toFixed(1) + " MiB"
          : Math.max(1, Math.round(bytes / 1024)) + " KB",
      ),
    ),
  );
}
export function MediaComposer({
  draft,
  disabled,
  onDraft,
  onDiscard,
  onError,
  onRecordingChange,
  icons,
}: {
  icons?: { file: ReactNode; image: ReactNode; voice: ReactNode };
  draft: MediaDraft | null;
  disabled: boolean;
  onDraft: (draft: MediaDraft) => void;
  onDiscard: () => void;
  onError: (error: string) => void;
  onRecordingChange: (recording: boolean) => void;
}) {
  const filePicker = useRef<HTMLInputElement>(null);
  const imagePicker = useRef<HTMLInputElement>(null);
  const captureRef = useRef<Capture | null>(null);
  const requestRef = useRef(0);
  const mountedRef = useRef(true);
  const [phase, setPhase] = useState<RecordingPhase>("idle");
  const [seconds, setSeconds] = useState(0);
  const preview = useDraftUrl(draft);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestRef.current++;
      const capture = captureRef.current;
      captureRef.current = null;
      if (capture) stopCapture(capture, true);
      // Leaving the composer also releases its recording state.
      onRecordingChange(false);
    };
  }, []);

  useEffect(() => {
    if (phase !== "recording") return;
    const interval = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(interval);
  }, [phase]);

  function resetRecording() {
    setPhase("idle");
    onRecordingChange(false);
  }

  function choose(
    event: ChangeEvent<HTMLInputElement>,
    kind: "file" | "image",
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const selected: MediaDraft = {
        file,
        kind: kind === "image" ? selectedImageKind(file) : kind,
      };
      validateMediaDraft(selected);
      onDraft(selected);
      onError("");
    } catch (error) {
      onError(message(error, "Unable to select this file."));
    }
  }

  async function recordVoice() {
    if (disabled || draft || phase !== "idle") return;
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      onError(
        "Voice recording is unavailable in this browser. You can still attach an audio file.",
      );
      return;
    }
    const request = ++requestRef.current;
    let stream: MediaStream | null = null;
    setSeconds(0);
    setPhase("requesting");
    onRecordingChange(true);
    onError("");
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current || request !== requestRef.current) {
        stopStream(stream);
        return;
      }
      const preferred = [
        "audio/webm;codecs=opus",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ].find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(
        stream,
        preferred ? { mimeType: preferred } : undefined,
      );
      const capture: Capture = {
        recorder,
        stream,
        chunks: [],
        bytes: 0,
        cancelled: false,
      };
      captureRef.current = capture;
      recorder.ondataavailable = (event) => {
        if (capture.cancelled || !event.data.size) return;
        capture.bytes += event.data.size;
        if (capture.bytes > CHATROOM_MEDIA_MAX_BYTES) {
          stopCapture(capture, true);
          if (mountedRef.current && captureRef.current === capture)
            onError(
              "Recording exceeded 20 MiB. Please record a shorter message.",
            );
          return;
        }
        capture.chunks.push(event.data);
      };
      recorder.onerror = () => {
        stopCapture(capture, true);
        if (mountedRef.current && captureRef.current === capture)
          onError("Unable to complete the voice recording.");
      };
      recorder.onstop = () => {
        stopStream(capture.stream);
        if (!mountedRef.current || captureRef.current !== capture) return;
        captureRef.current = null;
        resetRecording();
        if (capture.cancelled) return;
        try {
          const mime = (
            recorder.mimeType ||
            capture.chunks[0]?.type ||
            ""
          ).split(";")[0];
          const extension =
            mime === "audio/mp4"
              ? "m4a"
              : mime === "audio/ogg"
                ? "ogg"
                : mime === "audio/webm"
                  ? "webm"
                  : mime.split("/")[1];
          const file = new File(capture.chunks, "Voice message." + extension, {
            type: mime,
          });
          const selected: MediaDraft = { file, kind: "voice" };
          validateMediaDraft(selected);
          onDraft(selected);
        } catch (error) {
          onError(message(error, "The voice recording could not be saved."));
        }
      };
      recorder.start(1000);
      setPhase("recording");
    } catch (error) {
      if (stream) stopStream(stream);
      if (mountedRef.current && request === requestRef.current) {
        captureRef.current = null;
        resetRecording();
        onError(
          message(error, "Microphone permission or recording is unavailable."),
        );
      }
    }
  }

  function finishRecording(cancel: boolean) {
    if (phase === "requesting") {
      requestRef.current++;
      resetRecording();
      return;
    }
    const capture = captureRef.current;
    if (!capture) return;
    setPhase("stopping");
    stopCapture(capture, cancel);
  }

  const busy = disabled || phase !== "idle" || !!draft;
  return h(
    "div",
    { className: "chatroom-media-composer", "data-recording": phase },
    h("input", {
      ref: filePicker,
      type: "file",
      hidden: true,
      "aria-label": "Choose attachment file",
      onChange: (event: ChangeEvent<HTMLInputElement>) => choose(event, "file"),
    }),
    h("input", {
      ref: imagePicker,
      type: "file",
      hidden: true,
      "aria-label": "Choose image file",
      accept:
        "image/jpeg,image/png,image/webp,image/gif,image/avif,image/svg+xml,image/bmp,image/heic,image/heif,image/tiff,.jpg,.jpeg,.png,.gif,.webp,.avif,.svg,.bmp,.heic,.heif,.tif,.tiff",
      onChange: (event: ChangeEvent<HTMLInputElement>) =>
        choose(event, "image"),
    }),
    h(
      "div",
      {
        className: "chatroom-media-actions",
        role: "group",
        "aria-label": "Message attachments",
      },
      h(
        "button",
        {
          type: "button",
          disabled: busy,
          "aria-label": "Attach file",
          title: "Attach file",
          onClick: () => filePicker.current?.click(),
        },
        icons?.file ?? h(Paperclip, { size: 16, "aria-hidden": true }),
        h("span", null, "Attach file"),
      ),
      h(
        "button",
        {
          type: "button",
          disabled: busy,
          "aria-label": "Attach image",
          title: "Attach image",
          onClick: () => imagePicker.current?.click(),
        },
        icons?.image ?? h(ImageIcon, { size: 16, "aria-hidden": true }),
        h("span", null, "Image"),
      ),
      h(
        "button",
        {
          type: "button",
          disabled: busy,
          "aria-label": "Record voice message",
          title: "Record voice message",
          onClick: () => void recordVoice(),
        },
        icons?.voice ?? h(Mic, { size: 16, "aria-hidden": true }),
        h("span", null, "Voice message"),
      ),
      phase === "recording" || phase === "stopping"
        ? h(
            "span",
            { role: "status" },
            "Recording " +
              Math.floor(seconds / 60) +
              ":" +
              String(seconds % 60).padStart(2, "0"),
          )
        : null,
      phase === "requesting"
        ? h("span", { role: "status" }, "Requesting microphone…")
        : null,
      phase === "recording"
        ? h(
            "button",
            { type: "button", onClick: () => finishRecording(false) },
            h(Square, { size: 14, "aria-hidden": true }),
            "Stop",
          )
        : null,
      phase === "recording" || phase === "requesting"
        ? h(
            "button",
            { type: "button", onClick: () => finishRecording(true) },
            "Cancel recording",
          )
        : null,
    ),
    draft
      ? h(
          "div",
          {
            className: "chatroom-media-draft",
            role: "group",
            "aria-label": "Attachment ready to send",
          },
          draft.kind === "image" && preview
            ? h("img", { src: preview, alt: "Selected image preview" })
            : null,
          draft.kind === "voice" && preview
            ? h("audio", {
                src: preview,
                controls: true,
                preload: "metadata",
                "aria-label": "Preview voice recording",
              })
            : null,
          h(AttachmentLabel, {
            kind: draft.kind,
            name: draft.file.name,
            bytes: draft.file.size,
          }),
          h(
            "button",
            {
              type: "button",
              disabled,
              onClick: onDiscard,
              "aria-label": "Remove attachment draft",
            },
            h(X, { size: 15, "aria-hidden": true }),
            "Remove",
          ),
        )
      : null,
  );
}

export function MediaContent({
  media,
  auth,
  workspaceId,
  conversationId,
  senderId,
}: {
  media: ChatroomMedia;
  auth: AuthClientPort;
  workspaceId: string;
  conversationId: string;
  senderId: string;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef(true);
  const urlRef = useRef("");
  const loadingRef = useRef(false);
  const [url, setUrl] = useState("");
  const [blob, setBlob] = useState<Blob | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [inlineError, setInlineError] = useState(false);
  const format = attachmentPreviewFormat(media);
  const isImage = format.kind === "image";
  const isNativeImage =
    format.kind === "image" && !isPortableImageMime(format.mime);
  const canPreview = media.kind !== "voice" && format.kind !== "unsupported";
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = "";
    };
  }, []);

  async function load() {
    if (urlRef.current || loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    setError("");
    try {
      const blob = await downloadChatroomMedia(
        auth,
        media,
        workspaceId,
        conversationId,
        senderId,
      );
      if (!activeRef.current) return;
      const objectUrl = URL.createObjectURL(
        format.kind === "image"
          ? new Blob([blob], { type: format.mime })
          : blob,
      );
      urlRef.current = objectUrl;
      setBlob(blob);
      setUrl(objectUrl);
    } catch (error) {
      if (activeRef.current)
        setError(message(error, "Unable to load attachment."));
    } finally {
      loadingRef.current = false;
      if (activeRef.current) setLoading(false);
    }
  }

  useEffect(() => {
    if (
      !isNativeImage ||
      !hostRef.current ||
      typeof IntersectionObserver === "undefined"
    )
      return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        void load();
      }
    });
    observer.observe(hostRef.current);
    return () => observer.disconnect();
  }, [media.objectPath, isNativeImage]);

  return h(
    "div",
    { className: "chatroom-media-content", ref: hostRef, "aria-busy": loading },
    h(AttachmentLabel, {
      kind: media.kind,
      name: media.name,
      bytes: media.sizeBytes,
    }),
    url && isNativeImage && !inlineError
      ? h("img", {
          src: url,
          alt: media.name,
          onError: () => setInlineError(true),
        })
      : null,
    inlineError
      ? h(
          "span",
          { role: "status" },
          "Image cannot be decoded by this browser. Download the original.",
        )
      : null,
    canPreview
      ? h(
          "button",
          {
            type: "button",
            disabled: loading,
            onClick: () => {
              setPreviewOpen(true);
              void load();
            },
            "aria-label": isImage ? "Enlarge image" : "Preview attachment",
          },
          h(isImage ? Expand : Eye, { size: 15, "aria-hidden": true }),
          isImage ? "Enlarge image" : "Preview",
        )
      : null,
    previewOpen && blob && url
      ? h(AttachmentPreview, {
          media,
          auth,
          blob,
          downloadUrl: url,
          onClose: () => setPreviewOpen(false),
        })
      : null,
    url && media.kind === "voice"
      ? h("audio", {
          src: url,
          controls: true,
          preload: "metadata",
          "aria-label": "Play voice message",
        })
      : null,
    url
      ? h(
          "a",
          { href: url, download: media.name },
          h(Download, { size: 15, "aria-hidden": true }),
          "Download",
        )
      : h(
          "button",
          { type: "button", disabled: loading, onClick: () => void load() },
          loading
            ? "Loading…"
            : media.kind === "voice"
              ? "Load voice message"
              : media.kind === "image"
                ? "View image"
                : "Load attachment",
        ),
    error ? h("span", { role: "alert" }, error) : null,
  );
}
