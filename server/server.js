"use strict";

const express = require("express");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");

const defaultConfig = require("./config.js");
const { openDatabase } = require("./db/connection.js");
const { seedDatabase } = require("./db/migrations.js");
const { RacerRepository } = require("./db/repository.js");
const { RoomService } = require("./multiplayer/room-service.js");
const { getLanAddresses } = require("./security.js");

function createAppServer(overrides = {}) {
  const config = { ...defaultConfig, ...overrides };
  const db = openDatabase(config.dbPath);
  seedDatabase(db);
  const repo = new RacerRepository(db);

  const app = express();
  app.use(express.json({ limit: "64kb" }));

  // Optional CORS allowlist for cross-origin deployments
  if (config.corsOrigin) {
    const allowed = new Set(config.corsOrigin.split(",").map((s) => s.trim()).filter(Boolean));
    app.use((req, res, next) => {
      const origin = req.headers.origin;
      if (origin && allowed.has(origin)) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Vary", "Origin");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, OPTIONS");
      }
      if (req.method === "OPTIONS") return res.sendStatus(204);
      next();
    });
  }

  // Static files and main client entry point
  app.use("/static", express.static(path.join(config.rootDir, "static")));
  app.use("/prototype", express.static(path.join(config.rootDir, "prototype")));
  app.get(["/", "/index.html"], (_req, res) => {
    res.sendFile(path.join(config.rootDir, "prototype", "index.html"));
  });

  // ==================== REST API ====================

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, status: "healthy" });
  });

  app.get("/api/network-info", (_req, res) => {
    const actualPort = server.address()?.port || config.port;
    res.json({
      ok: true,
      port: actualPort,
      host: config.host,
      lanUrls: getLanAddresses(actualPort)
    });
  });

  app.get("/api/passages", (req, res) => {
    const passages = repo.listPassages({
      language: req.query.lang || req.query.language,
      topic: req.query.topic,
      difficulty: req.query.difficulty,
      length: req.query.length,
      limit: Number(req.query.limit) || 50
    });
    res.json({ ok: true, count: passages.length, passages });
  });

  app.get("/api/passages/sources", (_req, res) => {
    res.json({ ok: true, sources: repo.listSources() });
  });

  app.get("/api/daily-challenge", (req, res) => {
    const lang = req.query.lang === "fa" ? "fa" : "en";
    const daily = repo.getDailyChallenge(lang);
    if (!daily) return res.status(404).json({ ok: false, error: "No daily challenge found." });
    res.json({ ok: true, daily });
  });

  app.get("/api/leaderboards", (req, res) => {
    const scope = ["global", "daily", "weekly"].includes(req.query.scope)
      ? req.query.scope
      : "global";
    const language = ["all", "en", "fa"].includes(req.query.lang)
      ? req.query.lang
      : "all";
    const mode = typeof req.query.mode === "string" ? req.query.mode : "all";
    const limit = Math.max(1, Math.min(100, Number(req.query.limit) || 25));

    const entries = repo.getLeaderboard({ scope, language, mode, limit });
    res.json({ ok: true, scope, language, mode, entries });
  });

  // Guest session initialization / restoration
  app.post("/api/players/session", (req, res) => {
    const authHeader = String(req.headers.authorization || "");
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const token = bearer || req.body?.sessionToken || null;
    const displayName = req.body?.displayName;

    const result = repo.createOrRestorePlayer({ token, displayName });
    const achievements = repo.getPlayerAchievements(result.player.id);
    res.json({
      ok: true,
      player: result.player,
      sessionToken: result.sessionToken,
      achievements
    });
  });

  // Update authenticated player's own profile (verified via Bearer token)
  app.patch("/api/players/me", (req, res) => {
    const authHeader = String(req.headers.authorization || "");
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token) {
      return res.status(401).json({ ok: false, error: "Missing session token." });
    }
    const player = repo.getPlayerByToken(token);
    if (!player) {
      return res.status(401).json({ ok: false, error: "Invalid session token." });
    }

    const updated = repo.updatePlayerProfile(player.id, {
      displayName: req.body?.displayName,
      preferredUiLang: req.body?.preferredUiLang,
      preferredTheme: req.body?.preferredTheme
    });
    res.json({ ok: true, player: updated });
  });

  app.get("/api/players/:id/profile", (req, res) => {
    const player = repo.getPlayerById(req.params.id);
    if (!player) {
      return res.status(404).json({ ok: false, error: "Player not found." });
    }
    res.json({
      ok: true,
      player,
      achievements: repo.getPlayerAchievements(player.id),
      history: repo.getPlayerHistory(player.id, 15),
      headToHead: repo.getHeadToHeadStats(player.id, 10)
    });
  });

  app.get("/api/players/:id/history", (req, res) => {
    const player = repo.getPlayerById(req.params.id);
    if (!player) {
      return res.status(404).json({ ok: false, error: "Player not found." });
    }
    const limit = Math.max(1, Math.min(100, Number(req.query.limit) || 25));
    res.json({ ok: true, history: repo.getPlayerHistory(player.id, limit) });
  });

  const server = http.createServer(app);
  const ioOptions = config.corsOrigin
    ? {
        cors: {
          origin: config.corsOrigin.split(",").map((s) => s.trim()).filter(Boolean),
          methods: ["GET", "POST"]
        }
      }
    : {};
  const io = new Server(server, ioOptions);

  const roomService = new RoomService({ io, repo, config });

  app.get("/api/rooms/public", (_req, res) => {
    res.json({ ok: true, rooms: roomService.getPublicRoomsList() });
  });

  io.on("connection", (socket) => {
    roomService.attachSocketHandlers(socket);
  });

  // Safe error handler
  app.use((err, _req, res, _next) => {
    console.error("Unhandled HTTP error:", err.message);
    res.status(500).json({ ok: false, error: "Internal server error." });
  });

  async function close() {
    roomService.destroy();
    await new Promise((resolve) => io.close(() => resolve()));
    if (server.listening) {
      await new Promise((resolve) => server.close(() => resolve()));
    }
    db.close();
  }

  return { app, server, io, db, repo, roomService, config, close };
}

if (require.main === module) {
  const instance = createAppServer();
  const { server, config } = instance;
  server.listen(config.port, config.host, () => {
    const actualPort = server.address()?.port || config.port;
    console.log(`LAN Typing Race running at http://localhost:${actualPort}`);
    const lan = getLanAddresses(actualPort);
    if (lan.length > 0) {
      console.log("LAN addresses for friends on the same network:");
      for (const item of lan) {
        console.log(`  - ${item.url} (${item.interface})`);
      }
    }
  });
}

module.exports = { createAppServer };
