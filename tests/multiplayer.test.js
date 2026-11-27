"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { io: ioClient } = require("socket.io-client");
const { createAppServer } = require("../server/server.js");

function emitAck(socket, event, payload) {
  return new Promise((resolve) => {
    socket.emit(event, payload, (res) => resolve(res));
  });
}

function waitForEvent(socket, event, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), timeoutMs);
    socket.once(event, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

async function startTestServer(overrides = {}) {
  const instance = createAppServer({
    port: 0,
    host: "127.0.0.1",
    dbPath: ":memory:",
    countdownMs: 250,
    reconnectGraceMs: 5000,
    ...overrides
  });
  await new Promise((resolve) => instance.server.listen(0, "127.0.0.1", resolve));
  const port = instance.server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  return { ...instance, port, baseUrl };
}

function connectClient(baseUrl, auth = {}) {
  return new Promise((resolve, reject) => {
    const client = ioClient(baseUrl, {
      transports: ["websocket"],
      forceNew: true,
      reconnection: false,
      auth
    });
    client.once("connect", () => resolve(client));
    client.once("connect_error", reject);
  });
}

test("Multiplayer lifecycle: 8+ simultaneous players, server-authoritative validation, malicious progress rejection, and race completion", async () => {
  const srv = await startTestServer();
  const clients = [];

  try {
    // Connect 9 simultaneous players (verifying >8 player room capacity works)
    const host = await connectClient(srv.baseUrl);
    clients.push(host);

    const createRes = await emitAck(host, "room:create", {
      name: "HostPlayer",
      mode: "custom",
      visibility: "public",
      language: "fa",
      maxPlayers: 10,
      customText: "تایپ فارسی با نیم‌فاصله."
    });
    assert.equal(createRes.ok, true);
    const code = createRes.room.code;

    for (let i = 2; i <= 9; i++) {
      const c = await connectClient(srv.baseUrl);
      clients.push(c);
      const joinRes = await emitAck(c, "room:join", { code, name: `Racer${i}` });
      assert.equal(joinRes.ok, true);
    }

    // All 9 players mark Ready
    for (const c of clients) {
      c.emit("room:ready", true);
    }
    await new Promise((r) => setTimeout(r, 80));

    // Start race and wait for synchronized race:started
    const startedPromises = clients.map((c) => waitForEvent(c, "race:started"));
    const countdownPromise = waitForEvent(host, "race:countdown");

    const startRes = await emitAck(host, "race:start");
    assert.equal(startRes.ok, true);

    const countdownData = await countdownPromise;
    assert.equal(countdownData.passage, "تایپ فارسی با نیم‌فاصله.");
    await Promise.all(startedPromises);

    // Malicious client tries to spoof race:progress and race:finish directly
    const spoofProgress = await emitAck(clients[1], "race:progress", { progress: 1, wpm: 250 });
    assert.equal(spoofProgress.ok, false);
    const spoofFinish = await emitAck(clients[1], "race:finish", {});
    assert.equal(spoofFinish.ok, false);

    // Host types the entire Persian passage legitimately via authoritative race:input
    const tokens = [
      "ت", "ا", "ی", "پ", " ", "ف", "ا", "ر", "س", "ی", " ",
      "ب", "ا", " ", "ن", "ی", "م", "\u200C", "ف", "ا", "ص", "ل", "ه", "."
    ];

    let seq = 0;
    for (const tok of tokens) {
      seq += 1;
      const ack = await emitAck(host, "race:input", { seq, op: "char", value: tok });
      assert.equal(ack.ok, true);
      assert.equal(ack.accepted, true);
    }

    // Duplicate sequence number must be rejected
    const dupAck = await emitAck(host, "race:input", { seq, op: "char", value: "a" });
    assert.equal(dupAck.ok, false);

    // Verify server recorded host as finished #1 while spoofed client is at progress 0
    const room = srv.roomService.rooms.get(code);
    const hostPlayer = room.players.get(createRes.playerId);
    assert.equal(hostPlayer.finished, true);
    assert.equal(hostPlayer.rank, 1);

    const others = [...room.players.values()].filter((p) => p.playerId !== createRes.playerId);
    assert.ok(others.every((p) => p.finished === false));
  } finally {
    clients.forEach((c) => c.close());
    await srv.close();
  }
});

test("Server anti-cheat rejects implausible bot-speed typing bursts", async () => {
  const srv = await startTestServer();
  let bot;
  try {
    bot = await connectClient(srv.baseUrl);
    const longPassage = "This passage is long enough to trigger implausible bot speed detection immediately.";
    const createRes = await emitAck(bot, "room:create", {
      name: "SpeedBot",
      mode: "custom",
      language: "en",
      customText: longPassage
    });
    assert.equal(createRes.ok, true);
    bot.emit("room:ready", true);
    await new Promise((r) => setTimeout(r, 40));
    const started = waitForEvent(bot, "race:started");
    await emitAck(bot, "race:start");
    await started;

    // Blast 32 chars in a few milliseconds (> 320 WPM)
    let rejected = false;
    for (let i = 0; i < 32; i++) {
      const ack = await emitAck(bot, "race:input", { seq: i + 1, op: "char", value: longPassage[i] });
      if (!ack.ok && /implausible/i.test(ack.error || "")) {
        rejected = true;
        break;
      }
    }
    assert.equal(rejected, true);
  } finally {
    bot?.close();
    await srv.close();
  }
});

test("Reconnection during active race preserves seat, does NOT abort race, restores typed state, and completes cleanly", async () => {
  const srv = await startTestServer();
  let c1, c2, c1Reconnected;

  try {
    c1 = await connectClient(srv.baseUrl);
    c2 = await connectClient(srv.baseUrl);

    const createRes = await emitAck(c1, "room:create", {
      name: "Alice",
      mode: "custom",
      language: "en",
      maxPlayers: 4,
      customText: "Fast LAN typing race test."
    });
    assert.equal(createRes.ok, true);
    const code = createRes.room.code;
    const aliceToken = createRes.sessionToken;

    const joinRes = await emitAck(c2, "room:join", { code, name: "Bob" });
    assert.equal(joinRes.ok, true);

    c1.emit("room:ready", true);
    c2.emit("room:ready", true);
    await new Promise((r) => setTimeout(r, 60));

    const started1 = waitForEvent(c1, "race:started");
    const started2 = waitForEvent(c2, "race:started");
    await emitAck(c1, "race:start");
    await Promise.all([started1, started2]);

    // Alice types first 5 chars ("Fast ")
    const prefix = ["F", "a", "s", "t", " "];
    for (let i = 0; i < prefix.length; i++) {
      const ack = await emitAck(c1, "race:input", { seq: i + 1, op: "char", value: prefix[i] });
      assert.equal(ack.ok, true);
    }

    // Alice abruptly disconnects mid-race
    c1.close();
    await new Promise((r) => setTimeout(r, 80));

    // Race MUST still be in "racing" phase (not aborted!) and host migrated to Bob
    const room = srv.roomService.rooms.get(code);
    assert.equal(room.phase, "racing");
    assert.equal(room.hostPlayerId, joinRes.playerId);

    // Alice reconnects on a brand-new socket using her session token
    c1Reconnected = await connectClient(srv.baseUrl, { sessionToken: aliceToken });
    const recRes = await emitAck(c1Reconnected, "room:reconnect", { code, sessionToken: aliceToken });
    assert.equal(recRes.ok, true);
    assert.equal(recRes.reconnected, true);
    assert.equal(recRes.engineState.typed.length, 5);
    assert.equal(recRes.lastSeq, 5);

    // Wait for race:finished when both finish
    const finishedPromise = waitForEvent(c2, "race:finished");

    // Alice types the remaining 21 chars
    const rest = "LAN typing race test.";
    let seqA = recRes.lastSeq;
    for (const ch of rest) {
      seqA += 1;
      await emitAck(c1Reconnected, "race:input", { seq: seqA, op: "char", value: ch });
    }

    // Bob types all 26 chars
    const full = "Fast LAN typing race test.";
    let seqB = 0;
    for (const ch of full) {
      seqB += 1;
      await emitAck(c2, "race:input", { seq: seqB, op: "char", value: ch });
    }

    const finData = await finishedPromise;
    assert.equal(finData.results.length, 2);
    assert.equal(finData.results[0].finished, true);
    assert.equal(finData.results[1].finished, true);

    // Verify race was persisted in SQLite leaderboard
    const lb = srv.repo.getLeaderboard({ scope: "global", language: "en" });
    assert.equal(lb.length, 2);

    // Host (Bob) triggers Rematch
    const rematchRes = await emitAck(c2, "race:rematch");
    assert.equal(rematchRes.ok, true);
    assert.equal(srv.roomService.rooms.get(code).phase, "waiting");
  } finally {
    c1?.close();
    c2?.close();
    c1Reconnected?.close();
    await srv.close();
  }
});

test("Late joiners enter active races as spectators when allowSpectators is true", async () => {
  const srv = await startTestServer();
  let c1, watcher;

  try {
    c1 = await connectClient(srv.baseUrl);
    const createRes = await emitAck(c1, "room:create", {
      name: "SoloHost",
      mode: "custom",
      language: "en",
      allowSpectators: true,
      customText: "Spectators can watch live races."
    });
    const code = createRes.room.code;

    c1.emit("room:ready", true);
    await new Promise((r) => setTimeout(r, 50));
    const started = waitForEvent(c1, "race:started");
    await emitAck(c1, "race:start");
    await started;

    watcher = await connectClient(srv.baseUrl);
    const watchRes = await emitAck(watcher, "room:join", { code, name: "Viewer" });
    assert.equal(watchRes.ok, true);
    assert.equal(watchRes.spectator, true);

    // Spectator cannot submit typing inputs
    const inputRes = await emitAck(watcher, "race:input", { seq: 1, op: "char", value: "S" });
    assert.equal(inputRes.ok, false);
  } finally {
    c1?.close();
    watcher?.close();
    await srv.close();
  }
});
