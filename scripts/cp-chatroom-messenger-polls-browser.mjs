import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// The caller enforces a disposable loopback Auth/PostgREST/Realtime stack.
export async function verifyPolls({
  signup,
  browser,
  anotherSession,
  openChat,
  waitForReplyFixtureQuiet,
  workspaceId,
  apiUrl,
  apiKey,
}) {
  const a = await signup(),
    b = await signup(),
    c = await signup(),
    outsider = await signup();
  const pa = await browser(a, b.userId),
    pb = await browser(b, a.userId);
  await Promise.all([openChat(pa), openChat(pb)]);
  assert.equal(
    await pa
      .getByRole("button", { name: "Create a poll", exact: true })
      .count(),
    0,
    "No poll in direct conversation",
  );
  const rpc = (page, name, args) =>
    page.evaluate(({ name, args }) => window.qa.api.rpc(name, args), {
      name,
      args,
    });
  const title = "Disposable group poll " + randomUUID().slice(0, 8);
  const group = await rpc(pa, "chatroom_create_group_v1", {
    p_workspace_id: workspaceId,
    p_title: title,
    p_participant_ids: [b.userId, c.userId],
  });
  const scope = { p_workspace_id: workspaceId, p_conversation_id: group.id };
  const groupRow = (page) =>
    page.locator(".chatroom-conversation-row").filter({ hasText: title });
  await Promise.all([groupRow(pa).click(), groupRow(pb).click()]);
  const trigger = (page) =>
    page.getByRole("button", { name: "Create a poll", exact: true });
  const question = "Preferred meeting time?";
  const originalInput = pa.getByRole("textbox", { name: "Message text" });
  await originalInput.fill("Keep this ordinary draft");
  await trigger(pa).click();
  const dialog = pa.getByRole("dialog", { name: "Create a poll" });
  await dialog
    .getByRole("textbox", { name: "Question", exact: true })
    .fill(question);
  await dialog
    .getByRole("textbox", { name: "Option 1", exact: true })
    .fill("Morning");
  await dialog
    .getByRole("textbox", { name: "Option 2", exact: true })
    .fill("Afternoon");
  await dialog.getByRole("button", { name: "Add option", exact: true }).click();
  await dialog
    .getByRole("textbox", { name: "Option 3", exact: true })
    .fill("Evening");
  const createBefore = await pa.evaluate(
    () =>
      window.qa.rpcNames.filter((n) => n === "chatroom_create_poll_v1").length,
  );
  await dialog
    .getByRole("button", { name: "Create poll", exact: true })
    .click();
  await dialog.waitFor({ state: "hidden" });
  assert.equal(await originalInput.inputValue(), "Keep this ordinary draft");
  assert.equal(
    await pa.evaluate(
      () =>
        window.qa.rpcNames.filter((n) => n === "chatroom_create_poll_v1")
          .length,
    ),
    createBefore + 1,
  );
  const cards = (page) =>
    page
      .locator(".chatroom-message-row")
      .filter({ has: page.getByText(question, { exact: true }) })
      .getByRole("region", { name: "Group poll" });
  await cards(pb).waitFor({ timeout: 20000 });
  await cards(pa).waitFor();
  const history = await rpc(pa, "chatroom_list_messages_v1", scope);
  const created = history.messages.find((m) => m.body === "Poll: " + question);
  assert.ok(
    created &&
      history.messages.filter((m) => m.body === "Poll: " + question).length ===
        1,
  );
  assert.deepEqual(created.poll, {
    options: ["Morning", "Afternoon", "Evening"],
    votes: [],
    version: 0,
  });
  await waitForReplyFixtureQuiet(pa);
  await waitForReplyFixtureQuiet(pb);
  const measured = (page) =>
    page.evaluate(() => ({
      writes: window.qa.rpcNames.filter((n) => n === "chatroom_vote_poll_v1")
        .length,
      reads: window.qa.rpcNames.filter((n) => n === "chatroom_read_polls_v1")
        .length,
      history: window.qa.rpcNames.filter(
        (n) => n === "chatroom_list_messages_v1",
      ).length,
      receipts: window.qa.rpcNames.filter(
        (n) =>
          n === "chatroom_mark_read_v1" || n === "chatroom_mark_delivered_v1",
      ).length,
    }));
  const senderBefore = await measured(pb),
    peerBefore = await measured(pa);
  await cards(pb).locator('input[type="radio"]').nth(1).check();
  await cards(pb).getByRole("button", { name: "Vote", exact: true }).click();
  await cards(pa)
    .getByText("View votes (1)", { exact: true })
    .waitFor({ timeout: 20000 });
  await cards(pb)
    .getByRole("button", { name: "Change vote", exact: true })
    .waitFor();
  assert.equal(
    await cards(pb)
      .getByRole("button", { name: "Change vote", exact: true })
      .isDisabled(),
    true,
  );
  await waitForReplyFixtureQuiet(pa);
  await waitForReplyFixtureQuiet(pb);
  const peerAfter = await measured(pa),
    senderAfter = await measured(pb);
  assert.equal(senderAfter.writes, senderBefore.writes + 1);
  assert.equal(
    peerAfter.reads,
    peerBefore.reads + 1,
    "Exactly one peer poll batch",
  );
  assert.equal(peerAfter.history, peerBefore.history, "No peer history reload");
  assert.equal(
    peerAfter.receipts,
    peerBefore.receipts,
    "No peer receipt writes",
  );
  await cards(pa).locator('input[type="radio"]').nth(0).check();
  await cards(pa).getByRole("button", { name: "Vote", exact: true }).click();
  await cards(pb).getByText("View votes (2)", { exact: true }).waitFor();
  await cards(pb).locator('input[type="radio"]').nth(0).check();
  await cards(pb)
    .getByRole("button", { name: "Change vote", exact: true })
    .click();
  await pb.waitForFunction((id) => {
    const row = document.querySelector("#chatroom-message-" + id);
    return (
      row?.querySelector(".chatroom-poll-choice-title strong")?.textContent ===
      "2"
    );
  }, created.id);
  const changed = await rpc(pa, "chatroom_read_polls_v1", {
    ...scope,
    p_sequences: [created.sequence],
  });
  const poll = changed.items[0].poll;
  assert.equal(poll.version, 3);
  assert.deepEqual(
    poll.votes.map((v) => [v.userId, v.choice]).sort(),
    [
      [a.userId, 1],
      [b.userId, 1],
    ].sort(),
  );
  const duplicate = await rpc(pb, "chatroom_vote_poll_v1", {
    ...scope,
    p_message_id: created.id,
    p_choice: 1,
    p_expected_choice: 2,
  });
  assert.equal(duplicate.changed, false);
  assert.deepEqual(duplicate.poll, poll);
  const client = randomUUID();
  const retryArgs = {
    ...scope,
    p_client_message_id: client,
    p_question: "Retry fixture",
    p_options: ["A", "B"],
  };
  const first = await rpc(pa, "chatroom_create_poll_v1", retryArgs);
  const replay = await rpc(pa, "chatroom_create_poll_v1", retryArgs);
  assert.equal(first.replayed, false);
  assert.equal(replay.replayed, true);
  assert.equal(first.message.id, replay.message.id);
  const persisted = await rpc(pa, "chatroom_list_messages_v1", scope);
  assert.equal(
    persisted.messages.filter((m) => m.body === "Poll: Retry fixture").length,
    1,
  );
  assert.deepEqual(
    persisted.messages.find((m) => m.id === created.id).poll,
    poll,
  );
  // True second sign-in opens the original poll and its saved selection.
  const pb2 = await browser(await anotherSession(b), a.userId);
  await groupRow(pb2).click();
  await cards(pb2).getByText("View votes (2)", { exact: true }).waitFor();
  assert.ok(await cards(pb2).locator('input[type="radio"]').nth(0).isChecked());
  await cards(pb2).getByText("View votes (2)", { exact: true }).click();
  await cards(pb2).locator(".chatroom-poll-voters ul").waitFor();
  assert.equal(await cards(pb2).locator(".chatroom-poll-voters li").count(), 3);
  // A stale choice from another genuine session must not silently replace a vote.
  await assert.rejects(
    rpc(pb2, "chatroom_vote_poll_v1", {
      ...scope,
      p_message_id: created.id,
      p_choice: 3,
      p_expected_choice: 2,
    }),
    /409/,
  );
  assert.deepEqual(
    (
      await rpc(pb2, "chatroom_read_polls_v1", {
        ...scope,
        p_sequences: [created.sequence],
      })
    ).items[0].poll,
    poll,
  );
  // Existing M9 search and exact original context keep a clearly labeled poll question.
  await pb2
    .getByRole("button", { name: "Search conversation", exact: true })
    .click();
  const search = pb2.getByRole("region", { name: "Search conversation" });
  await search
    .getByRole("searchbox", { name: "Search conversation messages" })
    .fill("Preferred meeting");
  await search.getByRole("button", { name: "Search", exact: true }).click();
  await search
    .locator(".chatroom-discovery-result")
    .filter({ hasText: "Poll: " + question })
    .click();
  await pb2
    .locator("#chatroom-discovery-" + created.id)
    .getByText("Poll: " + question, { exact: true })
    .waitFor();
  await search
    .getByRole("button", { name: "Close message discovery", exact: true })
    .click();
  // Existing ordinary text and exact private Storage bytes after M11 activation.
  const ordinaryPeerBefore = await measured(pb);
  await pa.getByRole("button", { name: "Send message", exact: true }).click();
  const ordinaryRow = pb.locator(".chatroom-message-row").filter({
    has: pb.getByText("Keep this ordinary draft", { exact: true }),
  });
  await ordinaryRow.waitFor();
  assert.equal(await ordinaryRow.locator(".chatroom-poll-card").count(), 0);
  const ordinaryBytes = Buffer.from("exact post-poll ordinary bytes");
  await originalInput.fill("Post-poll attachment regression");
  await pa.locator('input[aria-label="Choose attachment file"]').setInputFiles({
    name: "poll-regression.txt",
    mimeType: "text/plain",
    buffer: ordinaryBytes,
  });
  await pa.getByRole("button", { name: "Send message", exact: true }).click();
  const fileRow = pb.locator(".chatroom-message-row").filter({
    has: pb.getByText("Post-poll attachment regression", { exact: true }),
  });
  await fileRow
    .getByRole("button", { name: "Load attachment", exact: true })
    .click();
  const download = pb.waitForEvent("download");
  await fileRow.getByRole("link", { name: "Download", exact: true }).click();
  assert.deepEqual(readFileSync(await (await download).path()), ordinaryBytes);
  assert.equal(await fileRow.locator(".chatroom-poll-card").count(), 0);
  await waitForReplyFixtureQuiet(pb);
  assert.equal(
    (await measured(pb)).reads,
    ordinaryPeerBefore.reads,
    "Ordinary messages add no poll reads",
  );
  console.log(
    "CP_CHATROOM_MESSENGER_POLLS_ORDINARY_MEDIA_PASS",
    JSON.stringify({ exactBytes: ordinaryBytes.length, ordinaryPollReads: 0 }),
  );
  for (const width of [1440, 390]) {
    for (const theme of ["light", "dark"]) {
      await pb2.setViewportSize({ width, height: 844 });
      await pb2.evaluate(
        (theme) =>
          document.documentElement.setAttribute("data-aps-monday-theme", theme),
        theme,
      );
      assert.equal(
        await pb2
          .locator("[data-chatroom-root]")
          .evaluate((el) => el.scrollWidth - el.clientWidth),
        0,
      );
      assert.equal(
        await cards(pb2).evaluate((el) => el.scrollWidth - el.clientWidth),
        0,
      );
      await trigger(pb2).click();
      const d = pb2.getByRole("dialog", { name: "Create a poll" });
      await d.waitFor();
      const bounds = await d.boundingBox();
      assert.ok(
        bounds && bounds.x >= 0 && bounds.x + bounds.width <= width + 1,
        "Poll composer fits viewport",
      );
      await d.getByRole("button", { name: "Cancel", exact: true }).click();
      await d.waitFor({ state: "hidden" });
      console.log(
        "CP_CHATROOM_MESSENGER_POLLS_LAYOUT_PASS",
        JSON.stringify({ width, theme }),
      );
    }
  }
  const outsiderHeaders = {
    apikey: apiKey,
    Authorization: "Bearer " + outsider.token,
    "Content-Type": "application/json",
  };
  for (const [name, args] of [
    ["chatroom_read_polls_v1", { ...scope, p_sequences: [created.sequence] }],
    [
      "chatroom_vote_poll_v1",
      {
        ...scope,
        p_message_id: created.id,
        p_choice: 2,
        p_expected_choice: null,
      },
    ],
  ]) {
    const response = await fetch(apiUrl.origin + "/rest/v1/rpc/" + name, {
      method: "POST",
      headers: outsiderHeaders,
      body: JSON.stringify(args),
    });
    assert.equal(response.status, 403, "Outsider denied");
  }
  const final = await rpc(pa, "chatroom_read_polls_v1", {
    ...scope,
    p_sequences: [created.sequence],
  });
  assert.deepEqual(final.items[0].poll, poll);
  console.log(
    "CP_CHATROOM_MESSENGER_POLLS_SIGNED_PASS",
    JSON.stringify({
      desktopMobile: true,
      layouts: 4,
      persistedVotes: 2,
      version: 3,
      createRetry: true,
      sameVoteRetry: true,
      peerBatchReads: 1,
      peerHistoryReads: 0,
      peerReceiptWrites: 0,
      outsiderDenied: true,
      staleSessionDenied: true,
      searchContextLabel: true,
      ordinaryAttachmentBytes: ordinaryBytes.length,
      ordinaryDraftPreserved: true,
    }),
  );
}
