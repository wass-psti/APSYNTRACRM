import React from "react";
import { createRoot } from "react-dom/client";
import { NativePortal } from "/frontend/apps/Intracom/ui/NativePortal.js";

const config = JSON.parse(document.getElementById("intracom-attachment-config").textContent);
const auth = { isSignedIn: true, userId: config.actorId };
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
createRoot(document.getElementById("root")).render(
  React.createElement(NativePortal, { auth, api, workspaceId: config.workspaceId }),
);
