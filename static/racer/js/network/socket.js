/*
 * RacerSocket: resilient Socket.IO wrapper with guest session token persistence,
 * sequenced authoritative typing input, and automatic room reconnection recovery.
 */
(function (root) {
  "use strict";

  const SESSION_KEY = "racer_session_v2";
  const ROOM_KEY = "racer_active_room_v2";

  class RacerSocket {
    constructor() {
      this.sessionToken = this._loadSessionToken();
      this.playerId = null;
      this.playerProfile = null;
      this.activeRoomCode = null;
      this.seq = 0;

      if (typeof root.io === "function") {
        this.socket = root.io({
          auth: { sessionToken: this.sessionToken || "" },
          reconnection: true,
          reconnectionAttempts: Infinity,
          reconnectionDelay: 600,
          reconnectionDelayMax: 4000
        });
      } else {
        // Safe offline stub when prototype/index.html is opened directly without the Node server
        this.socket = {
          connected: false,
          auth: {},
          on() {},
          emit(_ev, payload, cb) {
            const fn = typeof payload === "function" ? payload : cb;
            if (typeof fn === "function") {
              fn({ ok: false, error: "Server offline. Start the server with `npm start` and open http://localhost:3000" });
            }
          }
        };
      }
    }

    _loadSessionToken() {
      try {
        return window.localStorage.getItem(SESSION_KEY) || "";
      } catch (_e) {
        return "";
      }
    }

    saveSessionToken(token) {
      if (!token) return;
      this.sessionToken = token;
      this.socket.auth = { sessionToken: token };
      try {
        window.localStorage.setItem(SESSION_KEY, token);
      } catch (_e) {
        // Ignore storage quota / privacy mode errors
      }
    }

    setActiveRoom(code) {
      this.activeRoomCode = code || null;
      try {
        if (code) window.sessionStorage.setItem(ROOM_KEY, code);
        else window.sessionStorage.removeItem(ROOM_KEY);
      } catch (_e) {
        // Ignore
      }
    }

    getSavedRoomCode() {
      try {
        return window.sessionStorage.getItem(ROOM_KEY) || null;
      } catch (_e) {
        return null;
      }
    }

    resetSeq(val = 0) {
      this.seq = val;
    }

    nextSeq() {
      this.seq += 1;
      return this.seq;
    }

    on(event, handler) {
      this.socket.on(event, handler);
    }

    emit(event, payload, cb) {
      if (typeof payload === "function") {
        this.socket.emit(event, payload);
      } else if (typeof cb === "function") {
        this.socket.emit(event, payload, cb);
      } else {
        this.socket.emit(event, payload);
      }
    }

    emitAsync(event, payload) {
      return new Promise((resolve) => {
        this.socket.emit(event, payload, (res) => resolve(res || { ok: false, error: "No server response." }));
      });
    }

    async apiFetch(url, options = {}) {
      const headers = Object.assign({ "Content-Type": "application/json" }, options.headers || {});
      if (this.sessionToken) {
        headers.Authorization = `Bearer ${this.sessionToken}`;
      }
      try {
        const res = await fetch(url, { ...options, headers });
        const data = await res.json().catch(() => ({ ok: false, error: "Invalid response" }));
        return data;
      } catch (_err) {
        return { ok: false, error: "Server offline." };
      }
    }
  }

  root.RacerSocket = RacerSocket;
})(window);
