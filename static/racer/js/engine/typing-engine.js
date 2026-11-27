/*
 * TypingEngine: pure bilingual typing logic (Persian & English). No DOM, no timers, no clock.
 * Runs identically in the browser, Node.js unit tests, and the authoritative multiplayer server.
 *
 * Formulas (documented and consistent across both Persian and English):
 *   correctChars       = grapheme tokens in the typed buffer whose normalized form matches target[i]
 *   WPM                = (correctChars / 5) / elapsedMinutes     (5 chars = 1 standard word)
 *   rawWPM             = (typedChars / 5) / elapsedMinutes       (ignores uncorrected errors)
 *   CPM                = correctChars / elapsedMinutes           (language-neutral metric)
 *   rawCPM             = typedChars / elapsedMinutes
 *   accuracy           = (correctKeystrokes / totalKeystrokes) * 100
 *                        (each typed character counts once when typed; Backspace is not a keystroke,
 *                        so corrected mistakes still affect accuracy and do not inflate performance)
 *   errorRate          = (incorrectKeystrokes / totalKeystrokes) * 100
 *   consistency        = 100 - clamped(CV(intervalWPMs) * 100), measures steady typing rhythm
 *   elapsedMinutes     = ((finish or now) - firstKeyTime), clamped to at least 1 second
 *   elapsedMs          = (finish or now) - startTime (the official race clock)
 * Completion:
 *   - Standard mode: typed buffer length === target length AND wrongCount === 0
 *   - Time Trial mode: finishes when timeLimitMs elapses (via finishByTime) or passage completes
 */
(function (root, factory) {
  let unicodeUtils = null;
  if (typeof module === "object" && module.exports) {
    unicodeUtils = require("./unicode-utils.js");
    module.exports = factory(unicodeUtils);
  } else {
    unicodeUtils = root.UnicodeUtils;
    root.TypingEngine = factory(unicodeUtils);
  }
})(typeof self !== "undefined" ? self : this, function (UnicodeUtils) {
  "use strict";

  const STATE = Object.freeze({ UNTYPED: "untyped", CORRECT: "correct", WRONG: "wrong" });
  const CHARS_PER_WORD = 5;
  const MIN_ELAPSED_MS = 1000;
  const CONSISTENCY_BUCKET_MS = 2000;

  function fallbackSegment(text) {
    return Array.from(String(text).normalize("NFC"));
  }

  function fallbackNormalize(str, opts) {
    let s = String(str).normalize("NFC");
    if (opts && opts.caseSensitive === false) s = s.toLowerCase();
    return s;
  }

  class TypingEngine {
    constructor(text, options) {
      if (typeof text !== "string" || text.length === 0) {
        throw new Error("TypingEngine needs a non-empty string.");
      }

      const opts = options || {};
      const detectedLang = UnicodeUtils ? UnicodeUtils.detectLanguage(text) : "en";
      this.options = {
        language: opts.language || detectedLang,
        caseSensitive: opts.caseSensitive !== undefined ? Boolean(opts.caseSensitive) : true,
        normalizePersian: opts.normalizePersian !== undefined ? Boolean(opts.normalizePersian) : true,
        normalizeNumerals: opts.normalizeNumerals !== undefined ? Boolean(opts.normalizeNumerals) : true,
        timeLimitMs: Number(opts.timeLimitMs) > 0 ? Number(opts.timeLimitMs) : null
      };

      // Preserve the original NFC display text; never reverse or strip ZWNJ
      this.text = text.normalize("NFC");
      this._target = UnicodeUtils
        ? UnicodeUtils.segmentGraphemes(this.text, this.options.language)
        : fallbackSegment(this.text);
      this._normalizedTarget = this._target.map((token) => this._norm(token));
      this.reset();
    }

    reset() {
      this._typed = [];
      this._typedMatches = [];
      this._wrongCount = 0;
      this._keystrokes = 0;
      this._correctKeystrokes = 0;
      this._incorrectKeystrokes = 0;
      this._startTime = null;
      this._firstKeyTime = null;
      this._finishTime = null;
      this._keystrokeTimestamps = [];
    }

    get length() { return this._target.length; }
    get cursor() { return this._typed.length; }
    get isStarted() { return this._startTime !== null; }
    get isFinished() { return this._finishTime !== null; }
    get isRunning() { return this.isStarted && !this.isFinished; }
    get language() { return this.options.language; }
    get direction() { return UnicodeUtils ? UnicodeUtils.getDirection(this.options.language) : "ltr"; }
    get tokens() { return this._target; }

    /** Marks the moment the race goes live. Input is ignored before this. */
    start(now) {
      if (!this.isStarted) this._startTime = now;
    }

    charAt(index) { return this._target[index]; }

    getCharState(index) {
      if (index >= this._typed.length) return STATE.UNTYPED;
      return this._typedMatches[index] ? STATE.CORRECT : STATE.WRONG;
    }

    _norm(token) {
      if (UnicodeUtils) {
        return UnicodeUtils.normalizeForComparison(token, this.options);
      }
      return fallbackNormalize(token, this.options);
    }

    /** Types one grapheme token at the cursor. Returns {accepted, changes, cursor, finished}. */
    type(char, now) {
      if (!this.isRunning || this.cursor >= this.length) {
        return this._result(false, []);
      }

      const tokens = UnicodeUtils
        ? UnicodeUtils.segmentGraphemes(String(char), this.options.language)
        : fallbackSegment(String(char));

      if (tokens.length !== 1) {
        return this._result(false, []);
      }

      return this._applySingleToken(tokens[0], now);
    }

    /** Types a string (e.g., IME composition commit or multi-character input). */
    typeText(str, now) {
      if (!this.isRunning || typeof str !== "string" || str.length === 0) {
        return this._result(false, []);
      }

      const tokens = UnicodeUtils
        ? UnicodeUtils.segmentGraphemes(str, this.options.language)
        : fallbackSegment(str);

      if (tokens.length === 0) return this._result(false, []);

      const allChanges = [];
      let anyAccepted = false;

      for (const token of tokens) {
        if (!this.isRunning || this.cursor >= this.length) break;
        const step = this._applySingleToken(token, now);
        if (step.accepted) {
          anyAccepted = true;
          for (const ch of step.changes) allChanges.push(ch);
        }
      }

      return this._result(anyAccepted, allChanges);
    }

    _applySingleToken(token, now) {
      const index = this._typed.length;
      const correct = this._norm(token) === this._normalizedTarget[index];

      this._typed.push(token);
      this._typedMatches.push(correct);
      this._keystrokes += 1;

      if (this._firstKeyTime === null) this._firstKeyTime = now;
      if (correct) {
        this._correctKeystrokes += 1;
        this._keystrokeTimestamps.push(now);
      } else {
        this._incorrectKeystrokes += 1;
        this._wrongCount += 1;
      }

      if (this._typed.length === this.length && this._wrongCount === 0) {
        this._finishTime = now;
      }

      return this._result(true, [{ index, state: correct ? STATE.CORRECT : STATE.WRONG }]);
    }

    /** Deletes the previous character. */
    backspace() {
      if (!this.isRunning || this.cursor === 0) return this._result(false, []);
      const changes = [];
      this._pop(changes);
      return this._result(true, changes);
    }

    /** Ctrl+Backspace: deletes trailing spaces, then the word before the cursor. */
    backspaceWord() {
      if (!this.isRunning || this.cursor === 0) return this._result(false, []);
      const changes = [];
      while (this.cursor > 0 && this._typed[this.cursor - 1] === " ") this._pop(changes);
      while (this.cursor > 0 && this._typed[this.cursor - 1] !== " ") this._pop(changes);
      return this._result(true, changes);
    }

    /** Completes a time-limited race (Time Trial) at the official deadline. */
    finishByTime(now) {
      if (!this.isStarted || this.isFinished) return false;
      this._finishTime = now;
      return true;
    }

    /** Computes consistency (0-100) from variance in per-bucket typing speed. */
    _computeConsistency(now) {
      if (this._firstKeyTime === null || this._keystrokeTimestamps.length < 4) {
        return null;
      }
      const end = this.isFinished ? this._finishTime : now;
      const totalTypingMs = Math.max(0, end - this._firstKeyTime);
      const bucketCount = Math.floor(totalTypingMs / CONSISTENCY_BUCKET_MS);
      if (bucketCount < 2) return 100;

      const buckets = new Array(bucketCount).fill(0);
      for (const ts of this._keystrokeTimestamps) {
        const idx = Math.floor((ts - this._firstKeyTime) / CONSISTENCY_BUCKET_MS);
        if (idx >= 0 && idx < bucketCount) {
          buckets[idx] += 1;
        }
      }

      const mean = buckets.reduce((a, b) => a + b, 0) / bucketCount;
      if (mean <= 0) return 0;

      const variance = buckets.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) / bucketCount;
      const stdDev = Math.sqrt(variance);
      const cv = stdDev / mean;
      return Math.max(0, Math.min(100, Number(((1 - Math.min(cv, 1)) * 100).toFixed(1))));
    }

    getStats(now) {
      const typedChars = this._typed.length;
      const correctChars = typedChars - this._wrongCount;
      let elapsedMs = 0;
      if (this.isStarted) {
        const end = this.isFinished ? this._finishTime : now;
        elapsedMs = Math.max(0, end - this._startTime);
      }
      const typingMs =
        this._firstKeyTime === null
          ? 0
          : Math.max(0, (this.isFinished ? this._finishTime : now) - this._firstKeyTime);
      const minutes = Math.max(typingMs, MIN_ELAPSED_MS) / 60000;
      const live = this._firstKeyTime !== null;

      const accuracy =
        this._keystrokes === 0
          ? null
          : (this._correctKeystrokes / this._keystrokes) * 100;
      const errorRate =
        this._keystrokes === 0
          ? 0
          : (this._incorrectKeystrokes / this._keystrokes) * 100;

      return {
        elapsedMs,
        typingMs,
        typedChars,
        correctChars,
        wrongChars: this._wrongCount,
        incorrectKeystrokes: this._incorrectKeystrokes,
        correctKeystrokes: this._correctKeystrokes,
        totalAttempts: this._keystrokes,
        wpm: live ? correctChars / CHARS_PER_WORD / minutes : 0,
        rawWpm: live ? typedChars / CHARS_PER_WORD / minutes : 0,
        cpm: live ? correctChars / minutes : 0,
        rawCpm: live ? typedChars / minutes : 0,
        accuracy,
        errorRate,
        consistency: this._computeConsistency(now),
        progress: this.length > 0 ? correctChars / this.length : 0
      };
    }

    /** Exports deterministic state snapshot for reconnection sync. */
    serializeState() {
      return {
        typed: this._typed.slice(),
        keystrokes: this._keystrokes,
        correctKeystrokes: this._correctKeystrokes,
        incorrectKeystrokes: this._incorrectKeystrokes,
        startTime: this._startTime,
        firstKeyTime: this._firstKeyTime,
        finishTime: this._finishTime,
        keystrokeTimestamps: this._keystrokeTimestamps.slice(-300)
      };
    }

    /** Restores authoritative state snapshot after reconnection. */
    restoreState(snapshot) {
      this.reset();
      if (!snapshot) return;
      this._startTime = snapshot.startTime ?? null;
      this._firstKeyTime = snapshot.firstKeyTime ?? null;
      this._finishTime = snapshot.finishTime ?? null;
      this._keystrokes = Number(snapshot.keystrokes) || 0;
      this._correctKeystrokes = Number(snapshot.correctKeystrokes) || 0;
      this._incorrectKeystrokes = Number(snapshot.incorrectKeystrokes) || 0;
      this._keystrokeTimestamps = Array.isArray(snapshot.keystrokeTimestamps)
        ? snapshot.keystrokeTimestamps.slice()
        : [];

      if (Array.isArray(snapshot.typed)) {
        for (let i = 0; i < snapshot.typed.length && i < this._target.length; i++) {
          const tok = snapshot.typed[i];
          const ok = this._norm(tok) === this._normalizedTarget[i];
          this._typed.push(tok);
          this._typedMatches.push(ok);
          if (!ok) this._wrongCount += 1;
        }
      }
    }

    _pop(changes) {
      const index = this._typed.length - 1;
      this._typed.pop();
      const wasCorrect = this._typedMatches.pop();
      if (!wasCorrect) this._wrongCount -= 1;
      changes.push({ index, state: STATE.UNTYPED });
    }

    _result(accepted, changes) {
      return { accepted, changes, cursor: this.cursor, finished: this.isFinished };
    }
  }

  TypingEngine.STATE = STATE;
  TypingEngine.CHARS_PER_WORD = CHARS_PER_WORD;
  return TypingEngine;
});
