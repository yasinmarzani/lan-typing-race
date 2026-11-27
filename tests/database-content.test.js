"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");

const { openDatabase } = require("../server/db/connection.js");
const { seedDatabase } = require("../server/db/migrations.js");
const { RacerRepository } = require("../server/db/repository.js");
const { cleanPassageText } = require("../server/content/text-cleaner.js");
const { importFromTatoebaTsv } = require("../server/content/importer.js");

test("Text cleaner strips HTML/boilerplate, normalizes Persian, preserves ZWNJ, and rejects corrupted Unicode", () => {
  const dirtyFa = "<p>برنامه\u200Cنويسي [1] با كيفيت بالا باعث مي\u200Cشود نگهداري نرم\u200Cافزار در طول زمان بسيار ساده\u200Cتر و مطمئن\u200Cتر شود.</p>";
  const cleaned = cleanPassageText(dirtyFa, "fa");
  assert.equal(cleaned.ok, true);
  assert.ok(cleaned.text.includes("برنامه‌نویسی"));
  assert.ok(cleaned.text.includes("می‌شود"));
  assert.ok(!cleaned.text.includes("<p>"));
  assert.ok(!cleaned.text.includes("[1]"));

  const corrupted = cleanPassageText("Broken text \uFFFD with replacement character that should be rejected immediately.", "en");
  assert.equal(corrupted.ok, false);
  assert.equal(corrupted.reason, "corrupted_unicode");
});

test("SQLite seed database populates bilingual passages across all 9 topics with licenses and attribution", () => {
  const db = openDatabase(":memory:");
  seedDatabase(db);
  const repo = new RacerRepository(db);

  const enPassages = repo.listPassages({ language: "en", limit: 100 });
  const faPassages = repo.listPassages({ language: "fa", limit: 100 });
  assert.ok(enPassages.length >= 18);
  assert.ok(faPassages.length >= 18);

  const requiredTopics = [
    "science", "technology", "programming", "philosophy",
    "literature", "history", "psychology", "general", "conversation"
  ];
  const enTopics = new Set(enPassages.map((p) => p.topic));
  const faTopics = new Set(faPassages.map((p) => p.topic));
  for (const topic of requiredTopics) {
    assert.ok(enTopics.has(topic), `Missing EN topic: ${topic}`);
    assert.ok(faTopics.has(topic), `Missing FA topic: ${topic}`);
  }

  for (const p of [...enPassages, ...faPassages]) {
    assert.ok(p.license && p.license.length > 0);
    assert.ok(p.attribution_url && p.attribution_url.length > 0);
    assert.ok(p.word_count > 0 && p.char_count > 0);
  }

  db.close();
});

test("Tatoeba TSV importer cleans, bundles, deduplicates, and stores CC BY 2.0 FR attribution", () => {
  const db = openDatabase(":memory:");
  seedDatabase(db);
  const repo = new RacerRepository(db);

  const tmpFile = path.join(os.tmpdir(), `tatoeba-test-${Date.now()}.tsv`);
  const sampleTsv = [
    "1\tpes\tامروز هوا در تهران بسیار آفتابی و دلپذیر است.",
    "2\tpes\tدوستان ما برای مسابقه تایپ در شبکه محلی آماده شده‌اند.",
    "3\tpes\tتمرین روزانه باعث می‌شود سرعت و دقت نوشتن بهتر شود.",
    "4\teng\tThis sentence is English and should be ignored in Persian import."
  ].join("\n");
  fs.writeFileSync(tmpFile, sampleTsv, "utf8");

  try {
    const res1 = importFromTatoebaTsv(repo, tmpFile, "fa", "conversation");
    assert.equal(res1.imported, 1);

    // Re-importing the exact same file must deduplicate via SHA-256 hash
    const res2 = importFromTatoebaTsv(repo, tmpFile, "fa", "conversation");
    assert.equal(res2.imported, 0);
    assert.equal(res2.skipped, 1);
  } finally {
    fs.unlinkSync(tmpFile);
    db.close();
  }
});

test("Daily challenge, player stats, XP, Elo, achievements, and global/daily/weekly leaderboards persist in SQLite", () => {
  const db = openDatabase(":memory:");
  seedDatabase(db);
  const repo = new RacerRepository(db);

  const dailyEn = repo.getDailyChallenge("en", "2026-11-25");
  const dailyEnAgain = repo.getDailyChallenge("en", "2026-11-25");
  assert.equal(dailyEn.id, dailyEnAgain.id);

  const p1 = repo.createOrRestorePlayer({ displayName: "Aria" });
  const p2 = repo.createOrRestorePlayer({ displayName: "Sina" });

  // Restoring via session token returns the exact same player
  const restored = repo.createOrRestorePlayer({ token: p1.sessionToken });
  assert.equal(restored.player.id, p1.player.id);

  repo.recordRaceCompletion({
    raceId: "rc_test_001",
    roomCode: "TEST01",
    mode: "multiplayer",
    language: "en",
    passageId: dailyEn.id,
    difficulty: "medium",
    topic: "science",
    durationLimitMs: null,
    startedAt: 1000,
    finishedAt: 21000,
    results: [
      {
        playerId: p1.player.id,
        playerName: "Aria",
        finished: true,
        progress: 1,
        wpm: 92,
        rawWpm: 92,
        cpm: 460,
        accuracy: 100,
        errorRate: 0,
        consistency: 95,
        correctChars: 160,
        incorrectKeystrokes: 0,
        totalAttempts: 160,
        elapsedMs: 20000
      },
      {
        playerId: p2.player.id,
        playerName: "Sina",
        finished: true,
        progress: 1,
        wpm: 68,
        rawWpm: 72,
        cpm: 340,
        accuracy: 94.5,
        errorRate: 5.5,
        consistency: 88,
        correctChars: 160,
        incorrectKeystrokes: 9,
        totalAttempts: 169,
        elapsedMs: 24000
      }
    ]
  });

  const p1Updated = repo.getPlayerById(p1.player.id);
  const p2Updated = repo.getPlayerById(p2.player.id);
  assert.equal(p1Updated.total_wins, 1);
  assert.equal(p2Updated.total_losses, 1);
  assert.ok(p1Updated.elo_rating > 1200);
  assert.ok(p2Updated.elo_rating < 1200);
  assert.ok(p1Updated.xp > 100);

  const unlockedCodes = repo
    .getPlayerAchievements(p1.player.id)
    .filter((a) => a.unlocked_at)
    .map((a) => a.code);
  assert.ok(unlockedCodes.includes("first_race"));
  assert.ok(unlockedCodes.includes("speed_60"));
  assert.ok(unlockedCodes.includes("speed_90"));
  assert.ok(unlockedCodes.includes("perfectionist"));
  assert.ok(unlockedCodes.includes("multiplayer_win"));

  const lbGlobal = repo.getLeaderboard({ scope: "global", language: "en" });
  assert.equal(lbGlobal.length, 2);
  assert.equal(lbGlobal[0].player_id, p1.player.id);

  const lbDaily = repo.getLeaderboard({ scope: "daily", language: "en" });
  assert.equal(lbDaily.length, 2);

  const h2h = repo.getHeadToHeadStats(p1.player.id);
  assert.equal(h2h.length, 1);
  assert.equal(h2h[0].wins, 1);

  db.close();
});
