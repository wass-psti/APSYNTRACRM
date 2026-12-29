/**
 * AbortController-backed listener and timer lifecycle manager.
 * Guarantees deterministic teardown of window/document listeners and intervals
 * across sign-out, workspace transitions, and micro-host unmounts.
 */
export function createLifecycleScope() {
  let controller = new AbortController();
  const intervals = new Set();
  const timeouts = new Set();

  return {
    get signal() {
      return controller.signal;
    },
    get disposed() {
      return controller.signal.aborted;
    },
    listen(target, type, listener, options = {}) {
      if (!target || typeof target.addEventListener !== 'function' || controller.signal.aborted) {
        return false;
      }
      const normalized =
        typeof options === 'boolean'
          ? { capture: options, signal: controller.signal }
          : { ...options, signal: controller.signal };
      target.addEventListener(type, listener, normalized);
      return true;
    },
    setInterval(callback, delayMs) {
      if (controller.signal.aborted) return null;
      const id = globalThis.setInterval(callback, delayMs);
      intervals.add(id);
      return id;
    },
    setTimeout(callback, delayMs) {
      if (controller.signal.aborted) return null;
      const id = globalThis.setTimeout(() => {
        timeouts.delete(id);
        callback();
      }, delayMs);
      timeouts.add(id);
      return id;
    },
    dispose() {
      if (!controller.signal.aborted) controller.abort();
      for (const id of intervals) globalThis.clearInterval(id);
      intervals.clear();
      for (const id of timeouts) globalThis.clearTimeout(id);
      timeouts.clear();
    },
    reset() {
      this.dispose();
      controller = new AbortController();
    },
  };
}
