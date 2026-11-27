"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const UnicodeUtils = require("../static/racer/js/engine/unicode-utils.js");
const TypingEngine = require("../static/racer/js/engine/typing-engine.js");
const RaceState = require("../static/racer/js/engine/race-state.js");

test("Persian ZWNJ half-space is segmented as an explicit typeable token and never stripped", () => {
  const word = "می‌خواهم";
  const tokens = UnicodeUtils.segmentGraphemes(word, "fa");
  assert.deepEqual(tokens, ["م", "ی", "\u200C", "خ", "و", "ا", "ه", "م"]);
  assert.equal(UnicodeUtils.normalizeForComparison("\u200C", { language: "fa" }), "\u200C");
});

test("Persian and Arabic Yeh/Kaf variants match via comparison normalization while preserving displayed text", () => {
  const target = "کتاب‌های فارسی";
  const engine = new TypingEngine(target, { language: "fa" });
  engine.start(0);

  // Display text preserves original Persian characters and ZWNJ
  assert.equal(engine.text, target);
  assert.equal(engine.direction, "rtl");

  // Type Arabic Kaf (ك) and Arabic Yeh (ي) against Persian Kaf (ک) and Persian Yeh (ی)
  const arabicInput = "كتاب\u200Cهاي فارسي";
  const res = engine.typeText(arabicInput, 5000);
  assert.equal(res.accepted, true);
  assert.equal(res.finished, true);
  assert.equal(engine.getStats(5000).accuracy, 100);
});

test("Persian, Arabic-Indic, and ASCII numerals match when normalizeNumerals is enabled and differ when strict", () => {
  const target = "سال ۱۴۰۵ و 2026";
  const flexible = new TypingEngine(target, { language: "fa", normalizeNumerals: true });
  flexible.start(0);
  const resFlex = flexible.typeText("سال 1405 و ۲۰۲۶", 3000);
  assert.equal(resFlex.finished, true);

  const strict = new TypingEngine("عدد ۱۲", { language: "fa", normalizeNumerals: false });
  strict.start(0);
  strict.typeText("عدد ", 1000);
  strict.type("1", 1200);
  assert.equal(strict.getCharState(4), TypingEngine.STATE.WRONG);
});

test("Unicode NFC normalization handles composed vs decomposed characters consistently", () => {
  const nfd = "café".normalize("NFD");
  const nfc = "café".normalize("NFC");
  const engine = new TypingEngine(nfc, { language: "en" });
  engine.start(0);
  const res = engine.typeText(nfd, 2000);
  assert.equal(res.finished, true);
  assert.equal(engine.getStats(2000).accuracy, 100);
});

test("English case sensitivity is configurable", () => {
  const insensitive = new TypingEngine("Hello World", { language: "en", caseSensitive: false });
  insensitive.start(0);
  const res = insensitive.typeText("hello world", 2000);
  assert.equal(res.finished, true);

  const sensitive = new TypingEngine("Hello", { language: "en", caseSensitive: true });
  sensitive.start(0);
  sensitive.type("h", 100);
  assert.equal(sensitive.getCharState(0), TypingEngine.STATE.WRONG);
});

test("Persian punctuation, Backspace, and Ctrl+Backspace work properly", () => {
  const engine = new TypingEngine("سلام، خوبی؟", { language: "fa" });
  engine.start(0);
  engine.typeText("سلام، ", 1000);
  engine.type("غ", 1100);
  assert.equal(engine.getCharState(6), TypingEngine.STATE.WRONG);

  engine.backspace();
  assert.equal(engine.cursor, 6);
  engine.typeText("خوبی", 1500);
  engine.backspaceWord(); // removes "خوبی"
  assert.equal(engine.cursor, 6);

  const done = engine.typeText("خوبی؟", 3000);
  assert.equal(done.finished, true);
  // Accuracy reflects the corrected mistake (not inflated to 100%)
  const stats = engine.getStats(3000);
  assert.ok(stats.accuracy < 100);
  assert.equal(stats.incorrectKeystrokes, 1);
});

test("Full typing statistics: WPM, Raw WPM, CPM, Accuracy, Error Rate, and Consistency", () => {
  const text = "typing speed and accuracy test"; // 30 chars
  const engine = new TypingEngine(text, { language: "en" });
  engine.start(0);

  // Type steadily over 15 seconds (0.25 min) -> 30 chars = 6 words / 0.25 min = 24 WPM, 120 CPM
  const chars = [...text];
  chars.forEach((ch, idx) => {
    engine.type(ch, idx * 500);
  });

  // Last key at 29*500 = 14500ms, first key at 0ms -> typingMs = 14500ms
  const stats = engine.getStats(15000);
  const expectedMinutes = 14500 / 60000;
  assert.equal(stats.correctChars, 30);
  assert.equal(stats.incorrectKeystrokes, 0);
  assert.equal(stats.totalAttempts, 30);
  assert.equal(stats.errorRate, 0);
  assert.equal(stats.accuracy, 100);
  assert.ok(Math.abs(stats.wpm - (30 / 5) / expectedMinutes) < 0.01);
  assert.ok(Math.abs(stats.cpm - 30 / expectedMinutes) < 0.01);
  assert.ok(stats.consistency !== null && stats.consistency >= 80);
});

test("State serialization and restoration accurately recover mid-race progress", () => {
  const target = "برنامه‌نویسی تمیز با آزمون خودکار";
  const original = new TypingEngine(target, { language: "fa" });
  original.start(1000);
  original.typeText("برنامه‌نویسی ", 2500);

  const snapshot = original.serializeState();
  const restored = new TypingEngine(target, { language: "fa" });
  restored.restoreState(snapshot);

  assert.equal(restored.cursor, original.cursor);
  assert.equal(restored.getStats(3000).correctChars, original.getStats(3000).correctChars);
  const done = restored.typeText("تمیز با آزمون خودکار", 6000);
  assert.equal(done.finished, true);
});

test("RaceState supports time-trial countdown and automatic expiration", () => {
  const r = new RaceState({ countdownMs: 3000, durationLimitMs: 15000 });
  r.startCountdown(1000);
  r.tick(4000);
  assert.equal(r.phase, RaceState.PHASE.RACING);
  assert.deepEqual(r.getTimerDisplay(9000), { label: "Time left", text: "00:10" });
  r.tick(19000);
  assert.equal(r.phase, RaceState.PHASE.FINISHED);
});
