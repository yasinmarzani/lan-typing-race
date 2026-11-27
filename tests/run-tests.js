// Run with: node tests/run-tests.js
const assert = require("assert");
const TypingEngine = require("../static/racer/js/engine/typing-engine.js");
const RaceState = require("../static/racer/js/engine/race-state.js");

let passed = 0;
const test = (name, fn) => { fn(); passed += 1; console.log("ok -", name); };
const typeAll = (eng, s, t = 0) => [...s].forEach((c) => eng.type(c, t));

test("input is ignored before start", () => {
  const e = new TypingEngine("abc");
  assert.strictEqual(e.type("a", 0).accepted, false);
  assert.strictEqual(e.cursor, 0);
});
test("correct and wrong characters get the right state", () => {
  const e = new TypingEngine("abc"); e.start(0);
  e.type("a", 1); e.type("x", 2);
  assert.deepStrictEqual([0, 1, 2].map((i) => e.getCharState(i)), ["correct", "wrong", "untyped"]);
});
test("backspace restores untyped and fixes the error", () => {
  const e = new TypingEngine("abc"); e.start(0);
  e.type("x", 1);
  const r = e.backspace();
  assert.deepStrictEqual(r.changes, [{ index: 0, state: "untyped" }]);
  assert.strictEqual(e.cursor, 0);
  assert.strictEqual(e.backspace().accepted, false);
});
test("case, spaces and punctuation are exact; double spaces work", () => {
  const e = new TypingEngine("Hi,  Bob."); e.start(0);
  typeAll(e, "hi");
  assert.deepStrictEqual([0, 1].map((i) => e.getCharState(i)), ["wrong", "correct"]);
  e.type(",", 1); e.type(" ", 1); e.type(" ", 1);
  assert.deepStrictEqual([2, 3, 4].map((i) => e.getCharState(i)), ["correct", "correct", "correct"]);
});
test("cannot type past the end; finishing needs zero errors", () => {
  const e = new TypingEngine("ab"); e.start(0);
  e.type("a", 1); const r = e.type("x", 2);
  assert.strictEqual(r.finished, false);
  assert.strictEqual(e.type("z", 3).accepted, false);
  e.backspace(); const done = e.type("b", 5000);
  assert.strictEqual(done.finished, true);
  assert.strictEqual(e.type("q", 6000).accepted, false);
  assert.strictEqual(e.getStats(99999).elapsedMs, 5000);
});
test("WPM = correctChars/5 per minute", () => {
  const e = new TypingEngine("abcde".repeat(10)); e.start(0);
  e.type("a", 0); typeAll(e, "bcde" + "abcde".repeat(9), 60000); // first key at 0s, last at 60s
  assert.strictEqual(e.getStats(60000).wpm, 10);
});
test("WPM clock starts at the first keystroke, not at race start", () => {
  const e = new TypingEngine("abcde".repeat(10)); e.start(0);
  assert.strictEqual(e.getStats(5000).wpm, 0);          // nothing typed yet
  e.type("a", 5000); typeAll(e, "bcde" + "abcde".repeat(9), 65000);
  assert.strictEqual(e.getStats(65000).wpm, 10);        // 50 chars over 60s of typing, not 65s
});
test("uncorrected errors lower WPM but not rawWPM", () => {
  const e = new TypingEngine("abcde".repeat(10)); e.start(0);
  e.type("x", 0); typeAll(e, "bcde" + "abcde".repeat(9), 1); // 50 chars, first one wrong
  const s = e.getStats(60000);
  assert.strictEqual(s.rawWpm, 10); // 50 typed
  assert.strictEqual(s.wpm, (49 / 5) / 1);
});
test("accuracy counts corrected mistakes (backspace is not a keystroke)", () => {
  const e = new TypingEngine("abc"); e.start(0);
  e.type("x", 1); e.backspace(); typeAll(e, "abc", 2);
  assert.strictEqual(e.getStats(10).accuracy, 75);
});
test("Ctrl+Backspace removes trailing spaces then a word", () => {
  const e = new TypingEngine("one two three"); e.start(0);
  typeAll(e, "one two ");
  e.backspaceWord(); assert.strictEqual(e.cursor, 4);
  e.backspaceWord(); assert.strictEqual(e.cursor, 0);
});
test("charAt returns the expected character", () => {
  assert.strictEqual(new TypingEngine("a, b").charAt(1), ",");
});
test("reset clears everything", () => {
  const e = new TypingEngine("ab"); e.start(0); typeAll(e, "ab", 10); e.reset();
  assert.strictEqual(e.cursor, 0); assert.strictEqual(e.isStarted, false);
  assert.strictEqual(e.getStats(5).accuracy, null);
});
test("race state: idle display, countdown, switch to elapsed, finish", () => {
  const r = new RaceState({ countdownMs: 3000 });
  const seen = []; r.onChange((p) => seen.push(p));
  assert.deepStrictEqual(r.getTimerDisplay(0), { label: "Race starts in", text: "00:03" });
  r.startCountdown(1000);
  assert.strictEqual(r.getTimerDisplay(1000).text, "00:03");
  assert.strictEqual(r.getTimerDisplay(2500).text, "00:02");
  assert.strictEqual(r.getTimerDisplay(3999).text, "00:01");
  r.tick(3999); assert.strictEqual(r.phase, "countdown");
  r.tick(4000); assert.strictEqual(r.phase, "racing");
  assert.deepStrictEqual(r.getTimerDisplay(4000 + 84000), { label: "Elapsed time", text: "01:24" });
  r.finish(4000 + 90500);
  assert.deepStrictEqual(r.getTimerDisplay(999999), { label: "Elapsed time", text: "01:30" });
  assert.deepStrictEqual(seen, ["countdown", "racing", "finished"]);
});
console.log(`\n${passed} tests passed`);
