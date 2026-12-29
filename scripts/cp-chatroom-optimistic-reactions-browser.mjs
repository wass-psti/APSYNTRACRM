/** Paired browser measurements with real signed disposable PostgREST sessions.
 * Only the transport timing and failure injection are synthetic.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const emoji = { Love: "❤️", Wow: "😮", Like: "👍", Sad: "😢", Laugh: "😆" };
const p95 = (values) =>
  [...values].sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1];

export async function verifyOptimisticReactions({
  signup,
  browser,
  openChat,
  waitForReplyFixtureQuiet: quiet,
  workspaceId,
  apiUrl,
  apiKey,
}) {
  assert.equal(apiUrl.protocol, "http:");
  assert.ok(["127.0.0.1", "localhost"].includes(apiUrl.hostname));
  async function signed(account, name, args) {
    const response = await fetch(apiUrl.origin + "/rest/v1/rpc/" + name, {
      method: "POST",
      headers: {
        apikey: apiKey,
        Authorization: "Bearer " + account.token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(args),
    });
    assert.ok(response.ok, name + " HTTP " + response.status);
    return response.json();
  }
  async function fixture(variant, width) {
    const actor = await signup(),
      peer = await signup();
    const page = await browser(actor, peer.userId, { variant, width });
    await openChat(page);
    const direct = await signed(actor, "chatroom_open_direct_v1", {
      p_workspace_id: workspaceId,
      p_other_user_id: peer.userId,
    });
    const scope = { p_workspace_id: workspaceId, p_conversation_id: direct.id };
    const source = (
      await signed(actor, "chatroom_send_message_v1", {
        ...scope,
        p_client_message_id: randomUUID(),
        p_body: "Disposable optimistic reaction fixture",
      })
    ).message;
    const row = page.locator("#chatroom-message-" + source.id);
    await row.getByRole("button", { name: "React to message" }).waitFor();
    await page.evaluate(
      (width) =>
        document.documentElement.setAttribute(
          "data-aps-monday-theme",
          width === 390 ? "dark" : "light",
        ),
      width,
    );
    const draft = page.getByRole("textbox", { name: "Message text" });
    await draft.fill("Preserve this unsent draft");
    await quiet(page);
    return {
      page,
      row,
      actor,
      peer,
      scope,
      source,
      draft,
      version: 0,
      own: null,
      variant,
      width,
    };
  }
  const transport = (f) =>
    f.page.evaluate(() => ({
      ...window.qa.reactionTransport,
      calls: window.qa.rpcNames.length,
    }));
  const setTransport = (f, delayMs, fault = null) =>
    f.page.evaluate(
      ({ delayMs, fault }) =>
        Object.assign(window.qa.reactionTransport, { delayMs, fault }),
      { delayMs, fault },
    );
  const read = async (f) => {
    const projection = await signed(f.actor, "chatroom_read_reactions_v1", {
      ...f.scope,
      p_sequences: [f.source.sequence],
    });
    assert.equal(projection.items.length, 1);
    return projection.items[0].reactionState;
  };
  const own = (f, state) =>
    state.entries.find((x) => x.userId === f.actor.userId)?.reaction ?? null;
  const choose = async (f, label) => {
    await f.row.getByRole("button", { name: "React to message" }).click();
    return f.row.getByRole("button", { name: label, exact: true });
  };
  const show = async (f, kind) => {
    await f.page.waitForFunction(
      ({ id, kind, icon }) => {
        const badge = document.querySelector(
          "#chatroom-message-" + id + " .chatroom-reaction-badge",
        );
        return kind ? Boolean(badge?.textContent.includes(icon)) : !badge;
      },
      { id: f.source.id, kind, icon: kind ? emoji[kind] : null },
    );
  };
  const assertDraft = async (f) => {
    assert.equal(await f.draft.inputValue(), "Preserve this unsent draft");
    assert.equal(
      await f.page
        .locator("[data-chatroom-root]")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
      0,
    );
  };
  async function measure(f, label, desired) {
    await f.page.bringToFront();
    await quiet(f.page);
    await setTransport(f, 350);
    const before = await transport(f),
      button = await choose(f, label);
    await button.evaluate(
      (el, { id, desired, icon }) => {
        window.reactionPaint = null;
        el.addEventListener(
          "click",
          () => {
            const start = performance.now();
            const poll = () => {
              const badge = document.querySelector(
                "#chatroom-message-" + id + " .chatroom-reaction-badge",
              );
              if (desired ? badge?.textContent.includes(icon) : !badge) {
                requestAnimationFrame(() => {
                  window.reactionPaint = performance.now() - start;
                });
              } else requestAnimationFrame(poll);
            };
            requestAnimationFrame(poll);
          },
          { once: true, capture: true },
        );
      },
      { id: f.source.id, desired, icon: desired ? emoji[label] : null },
    );
    await button.click();
    await f.page.waitForFunction(() => Number.isFinite(window.reactionPaint));
    const elapsed = await f.page.evaluate(() => window.reactionPaint);
    if (f.variant === "candidate") {
      assert.equal(
        (await transport(f)).sent,
        before.sent,
        "Optimistic paint must precede network dispatch",
      );
      assert.equal(
        own(f, await read(f)),
        f.own,
        "Server value changed before the delayed write",
      );
    }
    await quiet(f.page);
    const after = await transport(f);
    assert.equal(after.attempts - before.attempts, 1);
    assert.equal(after.sent - before.sent, 1);
    assert.equal(after.confirmed - before.confirmed, 1);
    const state = await read(f);
    assert.equal(state.version, ++f.version);
    assert.equal(own(f, state), desired);
    assert.equal(state.entries.length, desired ? 1 : 0);
    f.own = desired;
    const calls = await f.page.evaluate(
      (start) => window.qa.rpcNames.slice(start),
      before.calls,
    );
    assert.equal(
      calls.filter((n) => n === "chatroom_set_reaction_v1").length,
      1,
    );
    assert.ok(
      calls.every((n) =>
        ["chatroom_set_reaction_v1", "chatroom_read_reactions_v1"].includes(n),
      ),
      JSON.stringify(calls),
    );
    const reads = calls.filter(
      (n) => n === "chatroom_read_reactions_v1",
    ).length;
    assert.ok(reads <= 1, "Existing bounded Realtime read budget exceeded");
    await assertDraft(f);
    return { elapsed, reads };
  }
  const candidateFixtures = [];
  for (const width of [1440, 390]) {
    const fixtures = {
      baseline: await fixture("baseline", width),
      candidate: await fixture("candidate", width),
    };
    candidateFixtures.push(fixtures.candidate);
    const samples = { baseline: [], candidate: [] };
    const changes = [
      ["Love", "love"],
      ["Wow", "wow"],
      ["Wow", null],
      ["Like", "like"],
      ["Like", null],
      ["Love", "love"],
    ];
    for (let pair = 0; pair < changes.length; pair++) {
      for (const variant of pair % 2
        ? ["candidate", "baseline"]
        : ["baseline", "candidate"]) {
        samples[variant].push(
          await measure(fixtures[variant], ...changes[pair]),
        );
      }
    }
    const baselineP95 = p95(samples.baseline.map((x) => x.elapsed)),
      candidateP95 = p95(samples.candidate.map((x) => x.elapsed));
    assert.ok(
      baselineP95 >= 300,
      "Baseline did not include the measured transport delay",
    );
    assert.ok(
      candidateP95 < 100,
      "Optimistic reaction p95 must be under 100ms",
    );
    assert.equal(samples.baseline.length, 6);
    assert.equal(samples.candidate.length, 6);
    console.log(
      "CP_CHATROOM_OPTIMISTIC_PAIRED_PASS " +
        JSON.stringify({
          width,
          pairs: 6,
          baselineP95,
          candidateP95,
          baselineReads: samples.baseline.map((x) => x.reads),
          candidateReads: samples.candidate.map((x) => x.reads),
          writesPerChange: 1,
        }),
    );
    await fixtures.baseline.page.context().close();
  }
  for (const f of candidateFixtures) {
    await f.page.bringToFront();
    await quiet(f.page);
    // Simulated disconnected request never reaches the genuine backend.
    await setTransport(f, 350, "reject");
    let before = await transport(f);
    await (await choose(f, "Wow")).click();
    await show(f, "Wow");
    await f.row.getByRole("alert").waitFor();
    await show(f, "Love");
    await quiet(f.page);
    assert.equal(own(f, await read(f)), "love");
    assert.equal((await transport(f)).sent, before.sent);
    assert.equal((await transport(f)).attempts, before.attempts + 1);
    await setTransport(f, 350);
    before = await transport(f);
    await f.row.getByRole("button", { name: "Retry", exact: true }).click();
    await show(f, "Wow");
    await quiet(f.page);
    assert.equal((await transport(f)).sent, before.sent + 1);
    assert.equal(own(f, await read(f)), "wow");
    // Backend confirms then the client loses the response. Existing signed
    // recovery must reconcile it; an explicit retry must not write again.
    await setTransport(f, 350, "lost");
    before = await transport(f);
    await (await choose(f, "Like")).click();
    await f.row.getByRole("alert").waitFor();
    await quiet(f.page);
    await show(f, "Like");
    assert.equal(own(f, await read(f)), "like");
    assert.equal((await transport(f)).sent, before.sent + 1);
    await setTransport(f, 0);
    before = await transport(f);
    await f.row.getByRole("button", { name: "Retry", exact: true }).click();
    await quiet(f.page);
    assert.equal((await transport(f)).attempts, before.attempts);
    assert.equal((await transport(f)).sent, before.sent);
    // Another genuine signed write to the same actor wins before delayed CAS.
    await setTransport(f, 1000);
    before = await transport(f);
    await (await choose(f, "Wow")).click();
    await show(f, "Wow");
    await signed(f.actor, "chatroom_set_reaction_v1", {
      ...f.scope,
      p_message_id: f.source.id,
      p_reaction: "sad",
      p_expected_reaction: "like",
    });
    await f.row.getByRole("alert").waitFor();
    await quiet(f.page);
    await show(f, "Sad");
    assert.equal(own(f, await read(f)), "sad");
    assert.equal((await transport(f)).sent, before.sent + 1);
    assert.equal((await transport(f)).confirmed, before.confirmed);
    await assertDraft(f);
    console.log(
      "CP_CHATROOM_OPTIMISTIC_RECOVERY_PASS " +
        JSON.stringify({
          width: f.width,
          rejectRollback: true,
          retryOnce: true,
          lostReceiptNoDuplicate: true,
          conflictingSignedStatePreserved: true,
        }),
    );
    await f.page.context().close();
  }
}
