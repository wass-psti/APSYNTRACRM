import {tradeLinkDisplayRevision} from './tradelink/revision-display.js';
const activeDialogs = new WeakSet();

/** Confirm a new revision without submitting or changing the open editor. */
export function confirmTradeLinkRevision(form, revision, documentCreatedAt) {
  const doc = form?.ownerDocument;
  const win = doc?.defaultView;
  if (
    !form?.isConnected ||
    !doc?.body ||
    !win ||
    !Number.isSafeInteger(revision) ||
    revision < 1 ||
    activeDialogs.has(doc)
  ) {
    return Promise.resolve(false);
  }

  const description = `Saving will increase the revision number from ${tradeLinkDisplayRevision(revision, documentCreatedAt)} to ${tradeLinkDisplayRevision(revision + 1, documentCreatedAt)}. Cancel keeps the current revision and leaves your edits open.`;
  const dialog = doc.createElement("dialog");
  if (typeof dialog.showModal !== "function") {
    return Promise.resolve(win.confirm(description));
  }

  dialog.className = "tl-revision-confirmation";
  dialog.setAttribute("aria-labelledby", "tl-revision-confirmation-title");
  dialog.setAttribute(
    "aria-describedby",
    "tl-revision-confirmation-description",
  );

  const heading = doc.createElement("h2");
  heading.id = "tl-revision-confirmation-title";
  heading.textContent = "Save a new revision?";
  const summary = doc.createElement("p");
  summary.id = "tl-revision-confirmation-description";
  summary.textContent = description;
  const actions = doc.createElement("div");
  actions.className = "tl-revision-confirmation-actions";

  const cancel = doc.createElement("button");
  cancel.type = "button";
  cancel.textContent = "Cancel";
  cancel.setAttribute("autofocus", "");
  const confirm = doc.createElement("button");
  confirm.type = "button";
  confirm.className = "tl-revision-confirmation-submit";
  confirm.textContent = "Confirm";
  actions.append(cancel, confirm);
  dialog.append(heading, summary, actions);

  return new Promise((resolve) => {
    const saveButton = form
      .closest(".tl-reference-editor")
      ?.querySelector('[data-action="tradelink-draft-submit"]');
    const priorFocus = doc.activeElement;
    const observer = new win.MutationObserver(() => {
      if (!form.isConnected) finish(false);
    });
    let finished = false;

    function abandon() {
      finish(false);
    }

    function finish(confirmed) {
      if (finished) return;
      finished = true;
      activeDialogs.delete(doc);
      observer.disconnect();
      win.removeEventListener("hashchange", abandon);
      win.removeEventListener("pagehide", abandon);
      if (dialog.open) dialog.close();
      dialog.remove();
      if (form.isConnected && !confirmed) {
        const focusTarget =
          priorFocus?.isConnected && priorFocus !== doc.body
            ? priorFocus
            : saveButton;
        focusTarget?.focus({ preventScroll: true });
      }
      resolve(confirmed);
    }

    cancel.addEventListener("click", abandon);
    confirm.addEventListener("click", () => finish(true));
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      abandon();
    });
    dialog.addEventListener("close", abandon);
    activeDialogs.add(doc);
    doc.body.append(dialog);
    try {
      dialog.showModal();
      observer.observe(doc.body, { childList: true, subtree: true });
      win.addEventListener("hashchange", abandon);
      win.addEventListener("pagehide", abandon);
    } catch {
      // A dialog that could not open must never be treated as confirmation.
      abandon();
    }
  });
}
