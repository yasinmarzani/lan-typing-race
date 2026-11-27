"use strict";

const crypto = require("crypto");
const TypingEngine = require("../../static/racer/js/engine/typing-engine.js");
const UnicodeUtils = require("../../static/racer/js/engine/unicode-utils.js");
const {
  generateRoomCode,
  sanitizePlayerName,
  sanitizeRoomCode,
  sanitizeRoomName,
  sanitizeCustomText,
  SocketRateLimiter
} = require("../security.js");

// Mid-tone, clearly different colors that stay visible on both the light and dark themes.
const CAR_PALETTE = [
  "#e53935", // Red
  "#1e88e5", // Blue
  "#43a047", // Green
  "#fb8c00", // Orange
  "#8e24aa", // Purple
  "#00acc1", // Cyan
  "#ec407a", // Pink
  "#fdd835", // Yellow
  "#6d4c41", // Brown
  "#7cb342", // Lime
  "#5c6bc0", // Indigo
  "#9e9e9e"  // Gray
];

// Extra colors for rooms larger than the palette (up to 32 players): spread hues evenly.
function generatedCarColor(index) {
  const hue = (index * 137.508) % 360; // golden angle keeps neighbors far apart
  const s = 0.7;
  const l = index % 2 === 0 ? 0.5 : 0.38;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + hue / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(255 * c).toString(16).padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

const VALID_MODES = new Set(["multiplayer", "solo", "time_trial", "daily", "custom", "h2h"]);
const VALID_DURATIONS = new Set([0, 15, 30, 60, 120]);
const MAX_PLAUSIBLE_WPM = 320;
const MIN_CHARS_FOR_SPEED_CHECK = 25;

class RoomService {
  constructor({ io, repo, config }) {
    this.io = io;
    this.repo = repo;
    this.config = config;
    this.rooms = new Map();
    this.rateLimiter = new SocketRateLimiter();

    this._cleanupInterval = setInterval(() => this._cleanupExpiredRooms(), 30000);
    if (this._cleanupInterval.unref) this._cleanupInterval.unref();
  }

  destroy() {
    clearInterval(this._cleanupInterval);
    for (const room of this.rooms.values()) {
      this._clearRoomTimers(room);
    }
    this.rooms.clear();
  }

  _clearRoomTimers(room) {
    if (room.countdownTimer) clearTimeout(room.countdownTimer);
    if (room.durationTimer) clearTimeout(room.durationTimer);
    if (room.standingsTimer) clearTimeout(room.standingsTimer);
    room.countdownTimer = null;
    room.durationTimer = null;
    room.standingsTimer = null;
    for (const p of room.players.values()) {
      if (p.disconnectTimer) clearTimeout(p.disconnectTimer);
      p.disconnectTimer = null;
    }
  }

  _cleanupExpiredRooms() {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      const anyConnected =
        [...room.players.values()].some((p) => p.connected) ||
        room.spectators.size > 0;
      const idleMs = now - room.lastActivityAt;
      if (!anyConnected && idleMs > this.config.reconnectGraceMs + 5000) {
        this._clearRoomTimers(room);
        this.rooms.delete(code);
      } else if (idleMs > this.config.roomIdleExpiryMs) {
        this._clearRoomTimers(room);
        this.rooms.delete(code);
      }
    }
    this.broadcastPublicRooms();
  }

  normalizeSettings(raw = {}) {
    const mode = VALID_MODES.has(raw.mode) ? raw.mode : "multiplayer";
    const language = raw.language === "fa" ? "fa" : "en";
    const visibility =
      mode === "solo" || mode === "h2h"
        ? "private"
        : raw.visibility === "private"
          ? "private"
          : "public";

    const requestedMax = Number.parseInt(raw.maxPlayers, 10);
    let maxPlayers = Number.isFinite(requestedMax)
      ? Math.max(2, Math.min(this.config.maxRoomCapacity, requestedMax))
      : this.config.defaultMaxPlayers;
    if (mode === "solo") maxPlayers = 1;
    if (mode === "h2h") maxPlayers = 2;

    const rawDur = Number.parseInt(raw.durationSeconds, 10);
    const durationSeconds =
      mode === "time_trial"
        ? VALID_DURATIONS.has(rawDur) && rawDur > 0
          ? rawDur
          : 60
        : VALID_DURATIONS.has(rawDur)
          ? rawDur
          : 0;

    return {
      name: sanitizeRoomName(raw.roomName || raw.name || ""),
      mode,
      visibility,
      language,
      difficulty: ["any", "easy", "medium", "hard"].includes(raw.difficulty) ? raw.difficulty : "any",
      topic: typeof raw.topic === "string" && raw.topic.trim() ? raw.topic.trim().toLowerCase() : "any",
      length: ["any", "short", "medium", "long"].includes(raw.length) ? raw.length : "any",
      durationSeconds,
      maxPlayers,
      allowSpectators: raw.allowSpectators !== false,
      caseSensitive: raw.caseSensitive !== false,
      normalizeNumerals: raw.normalizeNumerals !== false,
      customText: mode === "custom" ? sanitizeCustomText(raw.customText || "") : ""
    };
  }

  getPublicRoomsList() {
    const list = [];
    for (const room of this.rooms.values()) {
      if (room.settings.visibility !== "public") continue;
      if (room.settings.mode === "solo") continue;
      const connectedPlayers = [...room.players.values()].filter((p) => p.connected);
      if (connectedPlayers.length === 0) continue;
      const host = room.players.get(room.hostPlayerId);
      list.push({
        code: room.code,
        name: room.settings.name || `Room ${room.code}`,
        mode: room.settings.mode,
        language: room.settings.language,
        topic: room.settings.topic,
        difficulty: room.settings.difficulty,
        durationSeconds: room.settings.durationSeconds,
        phase: room.phase,
        players: room.players.size,
        maxPlayers: room.settings.maxPlayers,
        spectators: room.spectators.size,
        allowSpectators: room.settings.allowSpectators,
        host: host ? host.name : "Host"
      });
    }
    return list;
  }

  broadcastPublicRooms() {
    this.io.emit("rooms:list", this.getPublicRoomsList());
  }

  serializeRoom(room) {
    const now = Date.now();
    const players = [...room.players.values()].map((p) => {
      const stats = p.engine ? p.engine.getStats(now) : null;
      return {
        id: p.playerId,
        socketId: p.socketId,
        name: p.name,
        color: p.color,
        ready: p.ready,
        connected: p.connected,
        finished: p.finished,
        rank: p.rank,
        progress: stats ? Number(stats.progress.toFixed(4)) : 0,
        wpm: stats ? Math.round(stats.wpm) : 0,
        rawWpm: stats ? Math.round(stats.rawWpm) : 0,
        cpm: stats ? Math.round(stats.cpm) : 0,
        accuracy: stats && stats.accuracy !== null ? Number(stats.accuracy.toFixed(1)) : null,
        errorRate: stats ? Number(stats.errorRate.toFixed(1)) : 0,
        consistency: stats ? stats.consistency : null,
        correctChars: stats ? stats.correctChars : 0,
        incorrectKeystrokes: stats ? stats.incorrectKeystrokes : 0,
        totalAttempts: stats ? stats.totalAttempts : 0,
        elapsedMs: stats ? Math.round(stats.elapsedMs) : 0,
        xpEarned: p.xpEarned || 0,
        eloDelta: p.eloDelta || 0,
        newAchievements: p.newAchievements || []
      };
    });

    const spectators = [...room.spectators.values()].map((s) => ({
      id: s.playerId,
      name: s.name
    }));

    return {
      code: room.code,
      hostId: room.hostPlayerId,
      phase: room.phase,
      settings: {
        ...room.settings,
        customText: room.settings.mode === "custom" ? room.settings.customText : ""
      },
      startAt: room.startAt,
      durationLimitMs: room.durationLimitMs,
      serverNow: now,
      passageMeta: room.passageMeta,
      players,
      spectators,
      resultsRecorded: room.resultsRecorded
    };
  }

  emitRoomState(room) {
    room.lastActivityAt = Date.now();
    this.io.to(room.code).emit("room:state", this.serializeRoom(room));
    this.broadcastPublicRooms();
  }

  scheduleStandingsBroadcast(room) {
    if (room.standingsTimer) return;
    room.standingsTimer = setTimeout(() => {
      room.standingsTimer = null;
      if (!this.rooms.has(room.code)) return;
      const now = Date.now();
      const players = [...room.players.values()].map((p) => {
        const stats = p.engine ? p.engine.getStats(now) : null;
        return {
          id: p.playerId,
          connected: p.connected,
          finished: p.finished,
          rank: p.rank,
          progress: stats ? Number(stats.progress.toFixed(4)) : 0,
          wpm: stats ? Math.round(stats.wpm) : 0,
          rawWpm: stats ? Math.round(stats.rawWpm) : 0,
          cpm: stats ? Math.round(stats.cpm) : 0,
          accuracy: stats && stats.accuracy !== null ? Number(stats.accuracy.toFixed(1)) : null
        };
      });
      this.io.to(room.code).emit("race:standings", {
        code: room.code,
        phase: room.phase,
        serverNow: now,
        players
      });
    }, this.config.standingsThrottleMs);
  }

  _assignCarColor(room) {
    const used = new Set([...room.players.values()].map((p) => p.color));
    for (const c of CAR_PALETTE) {
      if (!used.has(c)) return c;
    }
    // Palette exhausted: generate a color nobody in this room has yet.
    for (let i = CAR_PALETTE.length; i < CAR_PALETTE.length + 200; i++) {
      const c = generatedCarColor(i);
      if (!used.has(c)) return c;
    }
    return CAR_PALETTE[room.players.size % CAR_PALETTE.length];
  }

  _resolvePlayer(socket, data = {}) {
    if (socket.data.playerId) {
      const existing = this.repo.getPlayerById(socket.data.playerId);
      if (existing) {
        if (data.name && sanitizePlayerName(data.name) !== existing.display_name) {
          const updated = this.repo.updatePlayerProfile(existing.id, { displayName: data.name });
          socket.data.playerName = updated.display_name;
          return { player: updated, sessionToken: socket.data.sessionToken };
        }
        return { player: existing, sessionToken: socket.data.sessionToken };
      }
    }

    const res = this.repo.createOrRestorePlayer({
      token: data.sessionToken || socket.handshake?.auth?.sessionToken,
      displayName: data.name
    });
    if (data.name && sanitizePlayerName(data.name) !== res.player.display_name) {
      res.player = this.repo.updatePlayerProfile(res.player.id, { displayName: data.name });
    }
    socket.data.playerId = res.player.id;
    socket.data.playerName = res.player.display_name;
    socket.data.sessionToken = res.sessionToken;
    return res;
  }

  _selectPassageForRoom(room) {
    const s = room.settings;
    if (s.mode === "custom") {
      const text = sanitizeCustomText(s.customText);
      if (text.length < 15) {
        return { error: "Custom passage must be at least 15 characters long." };
      }
      const detected = UnicodeUtils.detectLanguage(text);
      const lang = s.language || detected;
      return {
        text: lang === "fa" ? UnicodeUtils.normalizePersianDisplay(text) : text,
        meta: {
          id: null,
          language: lang,
          topic: "custom",
          difficulty: "custom",
          source_name: "Custom User Passage",
          author: "Room Host",
          license: "User-supplied text",
          attribution_url: ""
        }
      };
    }

    if (s.mode === "daily") {
      const daily = this.repo.getDailyChallenge(s.language);
      if (!daily) return { error: "No daily challenge passage available." };
      return {
        text: daily.text,
        meta: {
          id: daily.id,
          language: daily.language,
          topic: daily.topic,
          difficulty: daily.difficulty,
          challengeDate: daily.challenge_date,
          source_name: daily.source_name,
          author: daily.author,
          license: daily.license,
          attribution_url: daily.attribution_url
        }
      };
    }

    const picked = this.repo.pickRandomPassage({
      language: s.language,
      topic: s.topic,
      difficulty: s.difficulty,
      length: s.length,
      excludeId: room.lastPassageId
    });
    if (!picked) return { error: "No passages found in database." };

    let text = picked.text;
    // For longer time trials (60s/120s), combine 2 passages so fast typists don't run out of text
    if (s.mode === "time_trial" && s.durationSeconds >= 60) {
      const second = this.repo.pickRandomPassage({
        language: s.language,
        topic: s.topic,
        difficulty: s.difficulty,
        excludeId: picked.id
      });
      if (second) {
        text = `${picked.text} ${second.text}`;
      }
    }

    room.lastPassageId = picked.id;
    return {
      text,
      meta: {
        id: picked.id,
        language: picked.language,
        topic: picked.topic,
        difficulty: picked.difficulty,
        source_name: picked.source_name,
        author: picked.author,
        license: picked.license,
        attribution_url: picked.attribution_url
      }
    };
  }

  _startRaceInRoom(room) {
    const selected = this._selectPassageForRoom(room);
    if (selected.error) {
      return { ok: false, error: selected.error };
    }

    this._clearRoomTimers(room);

    room.raceId = `rc_${crypto.randomBytes(8).toString("hex")}`;
    room.phase = "countdown";
    room.passage = selected.text;
    room.passageMeta = selected.meta;
    room.resultsRecorded = false;
    room.finishedOrder = 0;

    const countdownMs = this.config.countdownMs;
    room.startAt = Date.now() + countdownMs;
    room.durationLimitMs =
      room.settings.durationSeconds > 0 ? room.settings.durationSeconds * 1000 : null;

    const engineOptions = {
      language: room.passageMeta.language,
      caseSensitive: room.settings.caseSensitive,
      normalizePersian: true,
      normalizeNumerals: room.settings.normalizeNumerals,
      timeLimitMs: room.durationLimitMs
    };

    for (const player of room.players.values()) {
      player.engine = new TypingEngine(room.passage, engineOptions);
      player.finished = false;
      player.rank = null;
      player.lastSeq = 0;
      player.xpEarned = 0;
      player.eloDelta = 0;
      player.newAchievements = [];
    }

    this.io.to(room.code).emit("race:countdown", {
      code: room.code,
      raceId: room.raceId,
      startAt: room.startAt,
      serverNow: Date.now(),
      durationLimitMs: room.durationLimitMs,
      passage: room.passage,
      passageMeta: room.passageMeta,
      engineOptions
    });

    this.emitRoomState(room);

    room.countdownTimer = setTimeout(() => {
      if (!this.rooms.has(room.code) || room.phase !== "countdown") return;
      room.countdownTimer = null;
      room.phase = "racing";
      const actualStart = Date.now();
      room.startAt = actualStart;

      for (const player of room.players.values()) {
        player.engine.start(actualStart);
      }

      this.io.to(room.code).emit("race:started", {
        code: room.code,
        startAt: room.startAt,
        serverNow: actualStart,
        durationLimitMs: room.durationLimitMs
      });

      this.emitRoomState(room);

      if (room.durationLimitMs) {
        room.durationTimer = setTimeout(() => {
          if (!this.rooms.has(room.code) || room.phase !== "racing") return;
          const finishNow = room.startAt + room.durationLimitMs;
          for (const player of room.players.values()) {
            if (!player.finished && player.engine) {
              player.engine.finishByTime(finishNow);
              player.finished = true;
            }
          }
          this._finalizeRace(room, finishNow);
        }, room.durationLimitMs);
      }
    }, countdownMs);

    return { ok: true };
  }

  _finalizeRace(room, finishedAt = Date.now()) {
    if (room.phase === "finished" && room.resultsRecorded) return;
    if (room.durationTimer) {
      clearTimeout(room.durationTimer);
      room.durationTimer = null;
    }

    room.phase = "finished";
    room.resultsRecorded = true;

    const resultsPayload = [];
    for (const p of room.players.values()) {
      const stats = p.engine ? p.engine.getStats(finishedAt) : null;
      resultsPayload.push({
        playerId: p.playerId,
        playerName: p.name,
        finished: Boolean(p.finished),
        progress: stats ? stats.progress : 0,
        wpm: stats ? stats.wpm : 0,
        rawWpm: stats ? stats.rawWpm : 0,
        cpm: stats ? stats.cpm : 0,
        accuracy: stats && stats.accuracy !== null ? stats.accuracy : 0,
        errorRate: stats ? stats.errorRate : 0,
        consistency: stats ? stats.consistency : null,
        correctChars: stats ? stats.correctChars : 0,
        incorrectKeystrokes: stats ? stats.incorrectKeystrokes : 0,
        totalAttempts: stats ? stats.totalAttempts : 0,
        elapsedMs: stats ? stats.elapsedMs : Math.max(0, finishedAt - (room.startAt || finishedAt))
      });
    }

    // Persist official server-computed standings to SQLite
    this.repo.recordRaceCompletion({
      raceId: room.raceId,
      roomCode: room.code,
      mode: room.settings.mode,
      language: room.passageMeta?.language || room.settings.language,
      passageId: room.passageMeta?.id || null,
      difficulty: room.passageMeta?.difficulty || room.settings.difficulty,
      topic: room.passageMeta?.topic || room.settings.topic,
      durationLimitMs: room.durationLimitMs,
      startedAt: room.startAt || finishedAt,
      finishedAt,
      results: resultsPayload
    });

    // Copy computed rank/xp/elo/achievements back to live room players
    const resultMap = new Map(resultsPayload.map((r) => [r.playerId, r]));
    for (const p of room.players.values()) {
      const r = resultMap.get(p.playerId);
      if (r) {
        p.rank = r.rank;
        p.xpEarned = r.xpEarned || 0;
        p.eloDelta = r.eloDelta || 0;
        p.newAchievements = r.newAchievements || [];
      }
    }

    this.io.to(room.code).emit("race:finished", {
      code: room.code,
      raceId: room.raceId,
      finishedAt,
      passageMeta: room.passageMeta,
      results: resultsPayload
    });

    this.emitRoomState(room);
  }

  _checkAllActiveFinished(room) {
    if (room.phase !== "racing") return;
    const activePlayers = [...room.players.values()].filter((p) => p.connected || p.finished);
    if (activePlayers.length === 0) return;
    if (activePlayers.every((p) => p.finished)) {
      this._finalizeRace(room, Date.now());
    }
  }

  _migrateHostIfNeeded(room) {
    const currentHost = room.players.get(room.hostPlayerId);
    if (currentHost && currentHost.connected) return;
    const nextHost = [...room.players.values()].find((p) => p.connected);
    if (nextHost) {
      room.hostPlayerId = nextHost.playerId;
      this.io.to(room.code).emit("room:notice", {
        type: "host_migrated",
        hostId: nextHost.playerId,
        hostName: nextHost.name
      });
    }
  }

  leaveRoom(socket, { immediate = true } = {}) {
    const code = socket.data.roomCode;
    if (!code) return;

    const room = this.rooms.get(code);
    socket.leave(code);
    socket.data.roomCode = null;
    const isSpectator = socket.data.isSpectator;
    socket.data.isSpectator = false;

    if (!room) return;
    const playerId = socket.data.playerId;

    if (isSpectator) {
      room.spectators.delete(playerId);
      this.emitRoomState(room);
      return;
    }

    const player = room.players.get(playerId);
    if (!player) return;

    // Ignore stale socket disconnect if player already reconnected on a newer socket
    if (player.socketId !== socket.id) return;

    if (!immediate && (room.phase === "countdown" || room.phase === "racing")) {
      // Keep seat during reconnection grace period! Never abort the race for others!
      player.connected = false;
      player.disconnectedAt = Date.now();
      this._migrateHostIfNeeded(room);
      this.emitRoomState(room);

      if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
      player.disconnectTimer = setTimeout(() => {
        player.disconnectTimer = null;
        if (!this.rooms.has(room.code)) return;
        if (player.connected) return;
        // Grace period elapsed: keep their finished record if finished, otherwise check if remaining racers finished
        if (room.phase === "racing") {
          this._checkAllActiveFinished(room);
        }
        const anyConnected =
          [...room.players.values()].some((p) => p.connected) ||
          room.spectators.size > 0;
        if (!anyConnected) {
          this._clearRoomTimers(room);
          this.rooms.delete(room.code);
          this.broadcastPublicRooms();
        } else {
          this.emitRoomState(room);
        }
      }, this.config.reconnectGraceMs);

      this._checkAllActiveFinished(room);
      return;
    }

    if (player.disconnectTimer) {
      clearTimeout(player.disconnectTimer);
      player.disconnectTimer = null;
    }

    room.players.delete(playerId);

    if (room.players.size === 0 && room.spectators.size === 0) {
      this._clearRoomTimers(room);
      this.rooms.delete(code);
      this.broadcastPublicRooms();
      return;
    }

    if (room.hostPlayerId === playerId) {
      this._migrateHostIfNeeded(room);
    }

    if (room.phase === "racing") {
      this._checkAllActiveFinished(room);
    }

    this.emitRoomState(room);
  }

  attachSocketHandlers(socket) {
    const sid = socket.id;

    // Send initial public rooms immediately on connect
    socket.emit("rooms:list", this.getPublicRoomsList());

    socket.on("session:init", (data, callback) => {
      const cb = typeof callback === "function" ? callback : () => {};
      const resolved = this._resolvePlayer(socket, data || {});
      cb({
        ok: true,
        player: resolved.player,
        sessionToken: resolved.sessionToken
      });
    });

    socket.on("rooms:browse", (...args) => {
      const cb = typeof args[args.length - 1] === "function" ? args[args.length - 1] : () => {};
      cb({ ok: true, rooms: this.getPublicRoomsList() });
    });

    socket.on("room:create", (data, callback) => {
      const cb = typeof callback === "function" ? callback : () => {};
      if (!this.rateLimiter.allow(`${sid}:room`, 10, 10000)) {
        return cb({ ok: false, error: "Too many requests. Please slow down." });
      }

      this.leaveRoom(socket, { immediate: true });
      const { player, sessionToken } = this._resolvePlayer(socket, data || {});
      const settings = this.normalizeSettings(data || {});

      if (settings.mode === "custom" && settings.customText.length < 15) {
        return cb({ ok: false, error: "Custom passage must be at least 15 characters." });
      }

      const code = generateRoomCode(this.rooms, 6);
      const room = {
        code,
        hostPlayerId: player.id,
        phase: "waiting",
        settings,
        raceId: null,
        passage: "",
        passageMeta: null,
        lastPassageId: null,
        startAt: null,
        durationLimitMs: null,
        countdownTimer: null,
        durationTimer: null,
        standingsTimer: null,
        resultsRecorded: false,
        finishedOrder: 0,
        lastActivityAt: Date.now(),
        players: new Map(),
        spectators: new Map()
      };

      const autoReady = settings.mode === "solo";
      room.players.set(player.id, {
        playerId: player.id,
        socketId: socket.id,
        name: player.display_name,
        color: this._assignCarColor(room),
        ready: autoReady,
        connected: true,
        disconnectedAt: null,
        disconnectTimer: null,
        engine: null,
        finished: false,
        rank: null,
        lastSeq: 0,
        xpEarned: 0,
        eloDelta: 0,
        newAchievements: []
      });

      this.rooms.set(code, room);
      socket.join(code);
      socket.data.roomCode = code;
      socket.data.isSpectator = false;

      cb({
        ok: true,
        room: this.serializeRoom(room),
        playerId: player.id,
        sessionToken
      });
      this.emitRoomState(room);

      if (data?.autoStart) {
        room.players.get(player.id).ready = true;
        this._startRaceInRoom(room);
      }
    });

    socket.on("room:join", (data, callback) => {
      const cb = typeof callback === "function" ? callback : () => {};
      if (!this.rateLimiter.allow(`${sid}:room`, 15, 10000)) {
        return cb({ ok: false, error: "Too many requests. Please slow down." });
      }

      this.leaveRoom(socket, { immediate: true });
      const { player, sessionToken } = this._resolvePlayer(socket, data || {});
      const code = sanitizeRoomCode(data?.code);
      const asSpectator = Boolean(data?.spectator);

      const room = this.rooms.get(code);
      if (!room) {
        return cb({ ok: false, error: "Room not found." });
      }

      // Check if player already has a seat in this room (reconnect via join)
      if (room.players.has(player.id)) {
        return this._reattachPlayer(socket, room, player.id, cb);
      }

      if (asSpectator || room.phase !== "waiting") {
        if (!room.settings.allowSpectators) {
          return cb({
            ok: false,
            error: room.phase !== "waiting" ? "This race has already started." : "Spectators are disabled in this room."
          });
        }
        room.spectators.set(player.id, {
          playerId: player.id,
          socketId: socket.id,
          name: player.display_name
        });
        socket.join(code);
        socket.data.roomCode = code;
        socket.data.isSpectator = true;

        cb({
          ok: true,
          spectator: true,
          room: this.serializeRoom(room),
          passage: room.passage || null,
          playerId: player.id,
          sessionToken
        });
        this.emitRoomState(room);
        return;
      }

      if (room.players.size >= room.settings.maxPlayers) {
        return cb({ ok: false, error: "Room is full." });
      }

      room.players.set(player.id, {
        playerId: player.id,
        socketId: socket.id,
        name: player.display_name,
        color: this._assignCarColor(room),
        ready: false,
        connected: true,
        disconnectedAt: null,
        disconnectTimer: null,
        engine: null,
        finished: false,
        rank: null,
        lastSeq: 0,
        xpEarned: 0,
        eloDelta: 0,
        newAchievements: []
      });

      socket.join(code);
      socket.data.roomCode = code;
      socket.data.isSpectator = false;

      cb({
        ok: true,
        spectator: false,
        room: this.serializeRoom(room),
        playerId: player.id,
        sessionToken
      });
      this.emitRoomState(room);
    });

    socket.on("room:reconnect", (data, callback) => {
      const cb = typeof callback === "function" ? callback : () => {};
      const code = sanitizeRoomCode(data?.code);
      const token = data?.sessionToken;
      if (!code || !token) {
        return cb({ ok: false, error: "Missing room code or session token." });
      }
      const player = this.repo.getPlayerByToken(token);
      if (!player) {
        return cb({ ok: false, error: "Invalid session token." });
      }
      const room = this.rooms.get(code);
      if (!room || !room.players.has(player.id)) {
        return cb({ ok: false, error: "Active seat not found in room." });
      }

      socket.data.playerId = player.id;
      socket.data.playerName = player.display_name;
      socket.data.sessionToken = token;
      return this._reattachPlayer(socket, room, player.id, cb);
    });

    socket.on("matchmaking:find", (data, callback) => {
      const cb = typeof callback === "function" ? callback : () => {};
      const lang = data?.language === "fa" ? "fa" : "en";

      // Look for an open waiting public room in the requested language
      let targetRoom = null;
      for (const room of this.rooms.values()) {
        if (
          room.settings.visibility === "public" &&
          room.settings.mode === "multiplayer" &&
          room.settings.language === lang &&
          room.phase === "waiting" &&
          room.players.size < room.settings.maxPlayers
        ) {
          targetRoom = room;
          break;
        }
      }

      if (targetRoom) {
        // Join existing public room
        this.leaveRoom(socket, { immediate: true });
        const { player, sessionToken } = this._resolvePlayer(socket, data || {});
        targetRoom.players.set(player.id, {
          playerId: player.id,
          socketId: socket.id,
          name: player.display_name,
          color: this._assignCarColor(targetRoom),
          ready: false,
          connected: true,
          disconnectedAt: null,
          disconnectTimer: null,
          engine: null,
          finished: false,
          rank: null,
          lastSeq: 0,
          xpEarned: 0,
          eloDelta: 0,
          newAchievements: []
        });
        socket.join(targetRoom.code);
        socket.data.roomCode = targetRoom.code;
        socket.data.isSpectator = false;
        cb({
          ok: true,
          matched: true,
          room: this.serializeRoom(targetRoom),
          playerId: player.id,
          sessionToken
        });
        this.emitRoomState(targetRoom);
        return;
      }

      // Otherwise create a new public room for this language
      const { player, sessionToken } = this._resolvePlayer(socket, data || {});
      this.leaveRoom(socket, { immediate: true });
      const settings = this.normalizeSettings({
        mode: "multiplayer",
        visibility: "public",
        language: lang,
        maxPlayers: this.config.defaultMaxPlayers,
        roomName: lang === "fa" ? "مسابقه عمومی فارسی" : "Public English Race"
      });
      const code = generateRoomCode(this.rooms, 6);
      const room = {
        code,
        hostPlayerId: player.id,
        phase: "waiting",
        settings,
        raceId: null,
        passage: "",
        passageMeta: null,
        lastPassageId: null,
        startAt: null,
        durationLimitMs: null,
        countdownTimer: null,
        durationTimer: null,
        standingsTimer: null,
        resultsRecorded: false,
        finishedOrder: 0,
        lastActivityAt: Date.now(),
        players: new Map(),
        spectators: new Map()
      };
      room.players.set(player.id, {
        playerId: player.id,
        socketId: socket.id,
        name: player.display_name,
        color: this._assignCarColor(room),
        ready: false,
        connected: true,
        disconnectedAt: null,
        disconnectTimer: null,
        engine: null,
        finished: false,
        rank: null,
        lastSeq: 0,
        xpEarned: 0,
        eloDelta: 0,
        newAchievements: []
      });
      this.rooms.set(code, room);
      socket.join(code);
      socket.data.roomCode = code;
      socket.data.isSpectator = false;

      cb({
        ok: true,
        matched: false,
        room: this.serializeRoom(room),
        playerId: player.id,
        sessionToken
      });
      this.emitRoomState(room);
    });

    socket.on("room:settings", (data, callback) => {
      const cb = typeof callback === "function" ? callback : () => {};
      const room = this.rooms.get(socket.data.roomCode);
      if (!room || room.hostPlayerId !== socket.data.playerId) {
        return cb({ ok: false, error: "Only the room host can update settings." });
      }
      if (room.phase !== "waiting") {
        return cb({ ok: false, error: "Cannot change settings while racing." });
      }
      const next = this.normalizeSettings({ ...room.settings, ...data });
      if (next.maxPlayers < room.players.size) {
        next.maxPlayers = room.players.size;
      }
      room.settings = next;
      this.emitRoomState(room);
      cb({ ok: true, settings: room.settings });
    });

    socket.on("room:ready", (ready) => {
      const room = this.rooms.get(socket.data.roomCode);
      const player = room?.players.get(socket.data.playerId);
      if (!player || room.phase !== "waiting") return;
      player.ready = Boolean(ready);
      this.emitRoomState(room);
    });

    socket.on("race:start", (...args) => {
      const cb = typeof args[args.length - 1] === "function" ? args[args.length - 1] : () => {};
      const room = this.rooms.get(socket.data.roomCode);
      if (!room || room.hostPlayerId !== socket.data.playerId) {
        return cb({ ok: false, error: "Only the room host can start the race." });
      }
      if (room.phase !== "waiting" || room.players.size < 1) {
        return cb({ ok: false, error: "Race cannot be started right now." });
      }

      const connectedPlayers = [...room.players.values()].filter((p) => p.connected);
      if (room.players.size > 1 && !connectedPlayers.every((p) => p.ready)) {
        socket.emit("server:error", "All players must be ready before starting.");
        return cb({ ok: false, error: "All players must be ready before starting." });
      }

      const started = this._startRaceInRoom(room);
      if (!started.ok) {
        socket.emit("server:error", started.error);
        return cb(started);
      }
      cb({ ok: true });
    });

    socket.on("race:rematch", (...args) => {
      const cb = typeof args[args.length - 1] === "function" ? args[args.length - 1] : () => {};
      const room = this.rooms.get(socket.data.roomCode);
      if (!room || room.hostPlayerId !== socket.data.playerId) {
        return cb({ ok: false, error: "Only the host can start a rematch." });
      }
      if (room.phase !== "finished") {
        return cb({ ok: false, error: "Race is not finished yet." });
      }

      this._clearRoomTimers(room);
      room.phase = "waiting";
      room.passage = "";
      room.startAt = null;
      room.resultsRecorded = false;

      // Remove permanently disconnected players on rematch
      for (const [pid, p] of room.players.entries()) {
        if (!p.connected) {
          room.players.delete(pid);
        } else {
          p.ready = room.settings.mode === "solo";
          p.engine = null;
          p.finished = false;
          p.rank = null;
          p.lastSeq = 0;
          p.xpEarned = 0;
          p.eloDelta = 0;
          p.newAchievements = [];
        }
      }

      this.emitRoomState(room);
      cb({ ok: true });
    });

    // Authoritative typing input validation
    socket.on("race:input", (data, callback) => {
      const cb = typeof callback === "function" ? callback : () => {};
      // Allow up to 40 key events per second (supports fast typists & IME bursts)
      if (!this.rateLimiter.allow(`${sid}:input`, 40, 1000)) {
        return cb({ ok: false, error: "Input rate limit exceeded." });
      }

      const room = this.rooms.get(socket.data.roomCode);
      if (!room || room.phase !== "racing") {
        return cb({ ok: false, error: "Race is not active." });
      }

      const player = room.players.get(socket.data.playerId);
      if (!player || !player.engine || player.finished || socket.data.isSpectator) {
        return cb({ ok: false, error: "Not an active racer." });
      }

      const seq = Number.parseInt(data?.seq, 10);
      if (!Number.isFinite(seq) || seq <= player.lastSeq) {
        return cb({ ok: false, error: "Duplicate or out-of-order input sequence." });
      }

      const now = Date.now();
      const op = data?.op || "char";
      let result;

      if (op === "backspace") {
        result = player.engine.backspace();
      } else if (op === "backspaceWord") {
        result = player.engine.backspaceWord();
      } else if (op === "text") {
        const val = String(data?.value || "");
        if (val.length === 0 || val.length > 32) {
          return cb({ ok: false, error: "Invalid text burst length." });
        }
        result = player.engine.typeText(val, now);
      } else {
        const val = String(data?.value || "");
        if (val.length === 0 || val.length > 8) {
          return cb({ ok: false, error: "Invalid character input." });
        }
        result = player.engine.type(val, now);
      }

      player.lastSeq = seq;
      room.lastActivityAt = now;

      const stats = player.engine.getStats(now);

      // Plausible typing rate anti-cheat check
      const maxWpm = this.config.maxPlausibleWpm || MAX_PLAUSIBLE_WPM;
      if (stats.correctChars >= MIN_CHARS_FOR_SPEED_CHECK && stats.wpm > maxWpm) {
        // Undo the offending keystroke so an automated bot cannot finish at impossible speed
        player.engine.backspace();
        return cb({
          ok: false,
          error: "Implausible typing speed detected.",
          cursor: player.engine.cursor
        });
      }

      if (result.finished && !player.finished) {
        player.finished = true;
        room.finishedOrder += 1;
        player.rank = room.finishedOrder;

        this.io.to(room.code).emit("race:player_finished", {
          playerId: player.playerId,
          name: player.name,
          rank: player.rank,
          wpm: Math.round(stats.wpm),
          accuracy: stats.accuracy !== null ? Number(stats.accuracy.toFixed(1)) : 100
        });

        this._checkAllActiveFinished(room);
        if (room.phase === "racing") {
          this.emitRoomState(room);
        }
      } else {
        this.scheduleStandingsBroadcast(room);
      }

      cb({
        ok: true,
        seq,
        accepted: result.accepted,
        cursor: player.engine.cursor,
        finished: player.finished,
        stats: {
          wpm: Math.round(stats.wpm),
          rawWpm: Math.round(stats.rawWpm),
          cpm: Math.round(stats.cpm),
          accuracy: stats.accuracy !== null ? Number(stats.accuracy.toFixed(1)) : null,
          errorRate: Number(stats.errorRate.toFixed(1)),
          progress: Number(stats.progress.toFixed(4))
        }
      });
    });

    // Reject legacy client-reported progress spoofing explicitly
    socket.on("race:progress", (_data, callback) => {
      if (typeof callback === "function") {
        callback({ ok: false, error: "Client-reported progress is rejected; use race:input." });
      }
    });

    socket.on("race:finish", (_data, callback) => {
      if (typeof callback === "function") {
        callback({ ok: false, error: "Race finish is determined authoritatively by the server." });
      }
    });

    socket.on("room:leave", () => {
      this.leaveRoom(socket, { immediate: true });
    });

    socket.on("disconnect", () => {
      this.rateLimiter.clearPrefix(`${sid}:`);
      this.leaveRoom(socket, { immediate: false });
    });
  }

  _reattachPlayer(socket, room, playerId, cb) {
    const player = room.players.get(playerId);
    if (!player) return cb({ ok: false, error: "Seat expired." });

    if (player.disconnectTimer) {
      clearTimeout(player.disconnectTimer);
      player.disconnectTimer = null;
    }

    player.socketId = socket.id;
    player.connected = true;
    player.disconnectedAt = null;
    socket.join(room.code);
    socket.data.roomCode = room.code;
    socket.data.isSpectator = false;

    const engineState = player.engine ? player.engine.serializeState() : null;
    cb({
      ok: true,
      reconnected: true,
      room: this.serializeRoom(room),
      passage: room.passage || null,
      passageMeta: room.passageMeta,
      engineState,
      lastSeq: player.lastSeq,
      playerId
    });
    this.emitRoomState(room);
  }
}

module.exports = { RoomService, CAR_PALETTE };
