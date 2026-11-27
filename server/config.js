"use strict";

const path = require("path");

function parseIntEnv(name, fallback, min, max) {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const val = Number.parseInt(raw, 10);
  if (!Number.isFinite(val)) return fallback;
  if (min !== undefined && val < min) return min;
  if (max !== undefined && val > max) return max;
  return val;
}

const rootDir = path.resolve(__dirname, "..");

module.exports = {
  port: parseIntEnv("PORT", 3000, 0, 65535),
  host: process.env.HOST || "0.0.0.0",
  dbPath: process.env.DB_PATH || path.join(rootDir, "data", "racer.sqlite"),
  corsOrigin: process.env.CORS_ORIGIN || "",
  defaultMaxPlayers: parseIntEnv("DEFAULT_MAX_PLAYERS", 8, 2, 64),
  maxRoomCapacity: parseIntEnv("MAX_ROOM_CAPACITY", 32, 8, 128),
  reconnectGraceMs: parseIntEnv("RECONNECT_GRACE_MS", 30000, 1000, 300000),
  roomIdleExpiryMs: parseIntEnv("ROOM_IDLE_EXPIRY_MS", 1800000, 30000, 86400000),
  countdownMs: parseIntEnv("COUNTDOWN_MS", 3000, 200, 15000),
  standingsThrottleMs: 120,
  rootDir
};
