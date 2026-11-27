/*
 * RoomManager: orchestrates room creation, joining, spectating, public matchmaking,
 * invite link generation, and REST API queries for leaderboards, profile, LAN info, and sources.
 */
(function (root) {
  "use strict";

  class RoomManager {
    constructor(racerSocket) {
      this.net = racerSocket;
      this.publicRooms = [];
    }

    async initSession(displayName) {
      const res = await this.net.apiFetch("/api/players/session", {
        method: "POST",
        body: JSON.stringify({
          sessionToken: this.net.sessionToken || undefined,
          displayName: displayName || undefined
        })
      });
      if (res.ok && res.sessionToken) {
        this.net.saveSessionToken(res.sessionToken);
        this.net.playerId = res.player.id;
        this.net.playerProfile = res.player;
      }
      return res;
    }

    async updateProfile(patch) {
      const res = await this.net.apiFetch("/api/players/me", {
        method: "PATCH",
        body: JSON.stringify(patch)
      });
      if (res.ok && res.player) {
        this.net.playerProfile = res.player;
      }
      return res;
    }

    async createRoom(options) {
      return this.net.emitAsync("room:create", {
        ...options,
        sessionToken: this.net.sessionToken
      });
    }

    async joinRoom(code, name, spectator = false) {
      return this.net.emitAsync("room:join", {
        code,
        name,
        spectator,
        sessionToken: this.net.sessionToken
      });
    }

    async reconnectRoom(code) {
      return this.net.emitAsync("room:reconnect", {
        code,
        sessionToken: this.net.sessionToken
      });
    }

    async findPublicMatch(language, name) {
      return this.net.emitAsync("matchmaking:find", {
        language,
        name,
        sessionToken: this.net.sessionToken
      });
    }

    async updateRoomSettings(settings) {
      return this.net.emitAsync("room:settings", settings);
    }

    async fetchLeaderboard({ scope = "global", lang = "all", mode = "all" } = {}) {
      const qs = new URLSearchParams({ scope, lang, mode });
      return this.net.apiFetch(`/api/leaderboards?${qs.toString()}`);
    }

    async fetchProfile(playerId) {
      const id = playerId || this.net.playerId;
      if (!id) return { ok: false, error: "No player profile loaded." };
      return this.net.apiFetch(`/api/players/${encodeURIComponent(id)}/profile`);
    }

    async fetchNetworkInfo() {
      return this.net.apiFetch("/api/network-info");
    }

    async fetchSources() {
      return this.net.apiFetch("/api/passages/sources");
    }

    async fetchDailyPreview(lang) {
      return this.net.apiFetch(`/api/daily-challenge?lang=${encodeURIComponent(lang || "en")}`);
    }

    getInviteUrl(roomCode) {
      const url = new URL(window.location.href);
      url.search = "";
      url.searchParams.set("room", roomCode);
      return url.toString();
    }

    async copyInviteLink(roomCode) {
      const link = this.getInviteUrl(roomCode);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(link);
          return { ok: true, link };
        } catch (_e) {
          // Fallback below
        }
      }
      const temp = document.createElement("textarea");
      temp.value = link;
      temp.style.position = "fixed";
      temp.style.opacity = "0";
      document.body.appendChild(temp);
      temp.select();
      try {
        document.execCommand("copy");
      } catch (_e) {
        // Ignore
      }
      document.body.removeChild(temp);
      return { ok: true, link };
    }
  }

  root.RoomManager = RoomManager;
})(window);
