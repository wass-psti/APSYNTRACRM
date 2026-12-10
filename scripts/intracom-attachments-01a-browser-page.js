import React from "react";
import { createRoot } from "react-dom/client";
import { AttachmentPanel } from "/frontend/apps/Intracom/ui/AttachmentPanel.js";
import { createIntracomAttachmentClient } from "/frontend/apps/Intracom/attachments.js";
import { createIntracomRepository } from "/frontend/apps/Intracom/native-repository.js";

const configElement = document.getElementById("intracom-attachment-config");
if (!configElement) {
  throw new Error("INTRACOM attachment browser configuration is missing.");
}

const config = JSON.parse(configElement.textContent || "{}");
const auth = {
  isSignedIn: true,
  userId: config.actorId,
  async token() {
    return config.token;
  },
};

const api = {
  async rpc(name, args) {
    const response = await fetch(config.apiUrl + "/rest/v1/rpc/" + name, {
      method: "POST",
      headers: {
        apikey: config.apiKey,
        Authorization: "Bearer " + config.token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(args),
    });
    const data = await response.json();
    if (!response.ok) {
      const error = new Error(data.message || "RPC failed");
      error.code = data.code;
      throw error;
    }
    return data;
  },
};

const repository = createIntracomRepository({
  auth,
  api,
  workspaceId: config.workspaceId,
});
const service = createIntracomAttachmentClient({
  auth,
  workspaceId: config.workspaceId,
  baseUrl: config.apiUrl,
  apiKey: config.apiKey,
});
const root = createRoot(document.getElementById("root"));
let detail = null;

function render() {
  if (!detail) {
    root.render(React.createElement("p", null, "Loading…"));
    return;
  }

  root.render(
    React.createElement(
      "div",
      { className: "ic-react-root" },
      React.createElement(AttachmentPanel, {
        threadId: config.threadId,
        attachments: detail.attachments,
        canUpload: detail.actions.includes("attach"),
        service,
        onUpload: async (file, attachmentId) => {
          const record = await service.upload(
            config.threadId,
            file,
            attachmentId,
          );
          const command = {
            requestId: crypto.randomUUID(),
            threadId: config.threadId,
            expectedVersion: detail.thread.version,
            action: "attach",
            record,
          };
          window.__lastAttachmentCommand = command;
          window.__lastAttachmentAcknowledgement =
            await repository.submit(command);
          detail = await repository.loadThread(config.threadId);
          render();
        },
      }),
    ),
  );
}

async function refresh() {
  detail = await repository.loadThread(config.threadId);
  render();
}

window.__refreshAttachments = refresh;
await refresh();
