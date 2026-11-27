/*
 * RaceState: pure race lifecycle (idle -> countdown -> racing -> finished). No DOM.
 * Supports both standard passage races (elapsed clock) and time-trial races (remaining clock).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.RaceState = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const PHASE = Object.freeze({
    IDLE: "idle",
    WAITING: "waiting",
    COUNTDOWN: "countdown",
    RACING: "racing",
    FINISHED: "finished"
  });

  function formatClock(ms) {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
    const seconds = String(totalSeconds % 60).padStart(2, "0");
    return `${minutes}:${seconds}`;
  }

  class RaceState {
    constructor({ countdownMs = 3000, durationLimitMs = null } = {}) {
      this.countdownMs = countdownMs;
      this.durationLimitMs = durationLimitMs;
      this._listeners = [];
      this.phase = PHASE.IDLE;
      this.startTime = null;
      this.finishTime = null;
    }

    onChange(listener) { this._listeners.push(listener); }

    reset() {
      this.startTime = null;
      this.finishTime = null;
      this._setPhase(PHASE.IDLE);
    }

    startCountdown(now) {
      if (this.phase !== PHASE.IDLE && this.phase !== PHASE.WAITING) return false;
      this.startTime = now + this.countdownMs;
      this._setPhase(PHASE.COUNTDOWN);
      return true;
    }

    /** Call regularly. Moves countdown -> racing and handles time-trial expiration. */
    tick(now) {
      if (this.phase === PHASE.COUNTDOWN && now >= this.startTime) {
        this._setPhase(PHASE.RACING);
      }
      if (
        this.phase === PHASE.RACING &&
        this.durationLimitMs &&
        now >= this.startTime + this.durationLimitMs
      ) {
        this.finish(this.startTime + this.durationLimitMs);
      }
      return this.phase;
    }

    finish(now) {
      if (this.phase !== PHASE.RACING) return false;
      this.finishTime = now;
      this._setPhase(PHASE.FINISHED);
      return true;
    }

    /** Label and value for the single time panel, derived from the current phase. */
    getTimerDisplay(now) {
      switch (this.phase) {
        case PHASE.COUNTDOWN:
          return {
            label: "Race starts in",
            text: formatClock(Math.ceil((this.startTime - now) / 1000) * 1000)
          };
        case PHASE.RACING:
          if (this.durationLimitMs) {
            const remaining = Math.max(0, this.startTime + this.durationLimitMs - now);
            return {
              label: "Time left",
              text: formatClock(Math.ceil(remaining / 1000) * 1000)
            };
          }
          return { label: "Elapsed time", text: formatClock(now - this.startTime) };
        case PHASE.FINISHED:
          return { label: "Elapsed time", text: formatClock(this.finishTime - this.startTime) };
        default:
          return { label: "Race starts in", text: formatClock(this.countdownMs) };
      }
    }

    _setPhase(next) {
      if (next === this.phase) return;
      const previous = this.phase;
      this.phase = next;
      this._listeners.forEach((listener) => listener(next, previous));
    }
  }

  RaceState.PHASE = PHASE;
  RaceState.formatClock = formatClock;
  return RaceState;
});
