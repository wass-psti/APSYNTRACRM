/**
 * Create a reusable React host adapter.
 *
 * Dependencies are injectable so the lifecycle contract can be tested
 * without creating a browser DOM.
 */
export function createReactHostAdapter({
  createElement: makeElement,
  createRoot: makeRoot,
  flushSync: syncRender,
} = {}) {
  if (typeof makeElement !== "function" || typeof makeRoot !== "function") {
    throw new TypeError(
      "React host adapter requires createElement and createRoot functions.",
    );
  }
  if (syncRender !== undefined && typeof syncRender !== "function") {
    throw new TypeError("React host flushSync dependency must be a function.");
  }

  return function mountReactHost(container, Component, props = {}) {
    if (!container || typeof container !== "object") {
      throw new TypeError("A React host container is required.");
    }

    if (Component == null) {
      throw new TypeError("A React host component is required.");
    }

    const root = makeRoot(container);
    let disposed = false;
    let readySettled = false;
    let resolveReady;

    const ready = new Promise((resolve) => {
      resolveReady = resolve;
    });

    function settleReady(value) {
      if (readySettled) return;
      readySettled = true;
      resolveReady(value);
    }

    function onReady() {
      if (!disposed) settleReady(true);
    }

    function dispose() {
      if (disposed) return;

      disposed = true;
      settleReady(false);
      root.unmount();
    }

    let currentProps = { ...props };

    function render(element) {
      const commit = () => root.render(element);
      if (syncRender) syncRender(commit);
      else commit();
    }

    function update(nextProps = {}) {
      if (disposed) return false;
      if (!nextProps || typeof nextProps !== "object") {
        throw new TypeError("React host update props must be an object.");
      }

      currentProps = { ...currentProps, ...nextProps };
      render(makeElement(Component, { ...currentProps, onReady }));
      return true;
    }

    try {
      render(makeElement(Component, { ...currentProps, onReady }));
    } catch (error) {
      disposed = true;
      settleReady(false);

      try {
        root.unmount();
      } catch (cleanupError) {
        console.error(
          "[ReactHost] Root cleanup failed after render error.",
          cleanupError,
        );
      }

      throw error;
    }

    return Object.freeze({ ready, update, dispose });
  };
}
