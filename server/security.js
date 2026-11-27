"use strict";

const crypto = require("crypto");
const os = require("os");

const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateRoomCode(existingSet, length = 6) {
  const len = Math.max(4, Math.min(8, length));
  for (let attempt = 0; attempt < 50; attempt++) {
    const bytes = crypto.randomBytes(len);
    let code = "";
    for (let i = 0; i < len; i++) {
      code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
    }
    if (!existingSet || !existingSet.has(code)) {
      return code;
    }
  }
  return crypto.randomBytes(4).toString("hex").toUpperCase();
}

function generateSessionToken() {
  return crypto.randomBytes(24).toString("hex");
}

function hashToken(token) {
  return crypto.createHash("sha256").update(String(token || "")).digest("hex");
}

function sanitizePlayerName(raw) {
  const cleaned = String(raw || "")
    .normalize("NFC")
    .replace(/[\u0000-\u001F\u007F<>`]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 24);
  return cleaned || "Racer";
}

function sanitizeRoomCode(raw) {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8);
}

function sanitizeRoomName(raw) {
  return String(raw || "")
    .normalize("NFC")
    .replace(/[\u0000-\u001F\u007F<>`]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);
}

function sanitizeCustomText(raw) {
  const cleaned = String(raw || "")
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n+/g, " ")
    .trim();
  return cleaned.slice(0, 1200);
}

/**
 * Sliding-window per-socket rate limiter to protect against event flooding
 * while comfortably allowing high-speed typists (up to 25+ keys/sec + bursts).
 */
class SocketRateLimiter {
  constructor() {
    this._buckets = new Map();
  }

  allow(key, maxEvents, windowMs) {
    const now = Date.now();
    let bucket = this._buckets.get(key);
    if (!bucket) {
      bucket = { timestamps: [] };
      this._buckets.set(key, bucket);
    }
    const cutoff = now - windowMs;
    while (bucket.timestamps.length > 0 && bucket.timestamps[0] < cutoff) {
      bucket.timestamps.shift();
    }
    if (bucket.timestamps.length >= maxEvents) {
      return false;
    }
    bucket.timestamps.push(now);
    return true;
  }

  clearPrefix(prefix) {
    for (const key of this._buckets.keys()) {
      if (key.startsWith(prefix)) this._buckets.delete(key);
    }
  }
}

/**
 * Returns local IPv4 LAN addresses so the host can easily share the LAN URL with friends.
 */
function getLanAddresses(port) {
  const ifaces = os.networkInterfaces();
  const urls = [];
  for (const name of Object.keys(ifaces)) {
    for (const iface of ifaces[name] || []) {
      if (iface.family === "IPv4" && !iface.internal) {
        urls.push({
          interface: name,
          address: iface.address,
          url: `http://${iface.address}:${port}`
        });
      }
    }
  }
  return urls;
}

module.exports = {
  generateRoomCode,
  generateSessionToken,
  hashToken,
  sanitizePlayerName,
  sanitizeRoomCode,
  sanitizeRoomName,
  sanitizeCustomText,
  SocketRateLimiter,
  getLanAddresses
};
