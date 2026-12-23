type VisibilitySource = Pick<
  Document,
  "visibilityState" | "addEventListener" | "removeEventListener"
>;

function waitUntilVisible(
  visibility: VisibilitySource,
  signal: AbortSignal,
): Promise<void> {
  if (signal.aborted) return Promise.reject(new Error("Preview closed."));
  if (visibility.visibilityState === "visible") return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    function cleanup() {
      visibility.removeEventListener("visibilitychange", changed);
      signal.removeEventListener("abort", closed);
    }
    function changed() {
      if (visibility.visibilityState !== "visible") return;
      cleanup();
      resolve();
    }
    function closed() {
      cleanup();
      reject(new Error("Preview closed."));
    }
    visibility.addEventListener("visibilitychange", changed);
    signal.addEventListener("abort", closed, { once: true });
    if (signal.aborted) closed();
    else changed();
  });
}

// PDF.js schedules display rendering with animation frames, which browsers
// can suspend while hidden. Pause only the interrupted page attempt; never
// pause its cancellation or retry a genuine visible rendering failure.
export async function renderPdfWhileVisible(
  render: (signal: AbortSignal) => Promise<void>,
  signal: AbortSignal,
  visibility: VisibilitySource = document,
): Promise<void> {
  while (!signal.aborted) {
    await waitUntilVisible(visibility, signal);
    const attempt = new AbortController();
    let paused = false;
    const closed = () => attempt.abort();
    const changed = () => {
      if (visibility.visibilityState === "visible") return;
      paused = true;
      attempt.abort();
    };
    signal.addEventListener("abort", closed, { once: true });
    visibility.addEventListener("visibilitychange", changed);
    try {
      if (signal.aborted) closed();
      changed();
      if (!attempt.signal.aborted) await render(attempt.signal);
      if (signal.aborted) throw new Error("Preview closed.");
      if (!paused) return;
    } catch (error) {
      if (signal.aborted) throw new Error("Preview closed.");
      if (!paused) throw error;
    } finally {
      signal.removeEventListener("abort", closed);
      visibility.removeEventListener("visibilitychange", changed);
    }
  }
  throw new Error("Preview closed.");
}
