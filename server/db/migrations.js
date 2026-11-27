"use strict";

const { PASSAGE_SOURCES, SEED_PASSAGES, SEED_ACHIEVEMENTS } = require("../content/seed-passages.js");
const { cleanPassageText, normalizeTopic, normalizeDifficulty } = require("../content/text-cleaner.js");

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  applied_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS passage_sources (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  license TEXT NOT NULL,
  license_url TEXT NOT NULL,
  attribution_text TEXT NOT NULL,
  source_url TEXT NOT NULL,
  language_coverage TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS passages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  language TEXT NOT NULL CHECK (language IN ('en', 'fa')),
  text TEXT NOT NULL,
  topic TEXT NOT NULL,
  difficulty TEXT NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard')),
  word_count INTEGER NOT NULL,
  char_count INTEGER NOT NULL,
  source_id TEXT NOT NULL REFERENCES passage_sources(id),
  author TEXT NOT NULL DEFAULT '',
  license TEXT NOT NULL,
  attribution_url TEXT NOT NULL,
  hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_passages_lang_topic_diff
  ON passages(language, topic, difficulty);

CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  guest_token_hash TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  preferred_ui_lang TEXT NOT NULL DEFAULT 'en',
  preferred_theme TEXT NOT NULL DEFAULT 'classic',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS player_statistics (
  player_id TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  total_races INTEGER NOT NULL DEFAULT 0,
  total_wins INTEGER NOT NULL DEFAULT 0,
  total_losses INTEGER NOT NULL DEFAULT 0,
  best_wpm REAL NOT NULL DEFAULT 0,
  avg_wpm REAL NOT NULL DEFAULT 0,
  avg_accuracy REAL NOT NULL DEFAULT 0,
  best_wpm_en REAL NOT NULL DEFAULT 0,
  best_wpm_fa REAL NOT NULL DEFAULT 0,
  races_en INTEGER NOT NULL DEFAULT 0,
  races_fa INTEGER NOT NULL DEFAULT 0,
  total_chars_typed INTEGER NOT NULL DEFAULT 0,
  xp INTEGER NOT NULL DEFAULT 0,
  level INTEGER NOT NULL DEFAULT 1,
  elo_rating INTEGER NOT NULL DEFAULT 1200,
  current_streak INTEGER NOT NULL DEFAULT 0,
  best_streak INTEGER NOT NULL DEFAULT 0,
  last_race_date TEXT
);

CREATE TABLE IF NOT EXISTS race_history (
  id TEXT PRIMARY KEY,
  room_code TEXT NOT NULL,
  mode TEXT NOT NULL,
  language TEXT NOT NULL,
  passage_id INTEGER REFERENCES passages(id),
  difficulty TEXT NOT NULL DEFAULT 'medium',
  topic TEXT NOT NULL DEFAULT 'general',
  duration_limit_ms INTEGER,
  started_at INTEGER NOT NULL,
  finished_at INTEGER NOT NULL,
  player_count INTEGER NOT NULL DEFAULT 1,
  winner_player_id TEXT REFERENCES players(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_race_history_created
  ON race_history(created_at DESC);

CREATE TABLE IF NOT EXISTS race_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  race_id TEXT NOT NULL REFERENCES race_history(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  player_name TEXT NOT NULL,
  language TEXT NOT NULL,
  mode TEXT NOT NULL,
  rank INTEGER NOT NULL,
  wpm REAL NOT NULL,
  raw_wpm REAL NOT NULL,
  cpm REAL NOT NULL,
  accuracy REAL NOT NULL,
  error_rate REAL NOT NULL DEFAULT 0,
  consistency REAL,
  correct_chars INTEGER NOT NULL,
  incorrect_keystrokes INTEGER NOT NULL,
  total_attempts INTEGER NOT NULL,
  progress REAL NOT NULL,
  elapsed_ms INTEGER NOT NULL,
  finished INTEGER NOT NULL DEFAULT 0,
  xp_earned INTEGER NOT NULL DEFAULT 0,
  elo_delta INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_race_results_leaderboard
  ON race_results(language, mode, finished, wpm DESC);
CREATE INDEX IF NOT EXISTS idx_race_results_player
  ON race_results(player_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_race_results_created
  ON race_results(created_at DESC);

CREATE TABLE IF NOT EXISTS daily_challenges (
  challenge_date TEXT NOT NULL,
  language TEXT NOT NULL CHECK (language IN ('en', 'fa')),
  passage_id INTEGER NOT NULL REFERENCES passages(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (challenge_date, language)
);

CREATE TABLE IF NOT EXISTS achievements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  title_en TEXT NOT NULL,
  title_fa TEXT NOT NULL,
  description_en TEXT NOT NULL,
  description_fa TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'star',
  xp_reward INTEGER NOT NULL DEFAULT 50
);

CREATE TABLE IF NOT EXISTS player_achievements (
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  achievement_id INTEGER NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
  unlocked_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (player_id, achievement_id)
);
`;

function runMigrations(db) {
  db.exec(SCHEMA_SQL);
  const insertMig = db.prepare(
    "INSERT OR IGNORE INTO schema_migrations (version, name) VALUES (?, ?)"
  );
  insertMig.run(1, "initial_bilingual_typing_platform_schema");
}

function seedDatabase(db) {
  runMigrations(db);

  const upsertSource = db.prepare(`
    INSERT INTO passage_sources (id, name, license, license_url, attribution_text, source_url, language_coverage, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      license = excluded.license,
      license_url = excluded.license_url,
      attribution_text = excluded.attribution_text,
      source_url = excluded.source_url,
      language_coverage = excluded.language_coverage,
      notes = excluded.notes
  `);

  for (const src of PASSAGE_SOURCES) {
    upsertSource.run(
      src.id,
      src.name,
      src.license,
      src.license_url,
      src.attribution_text,
      src.source_url,
      src.language_coverage,
      src.notes
    );
  }

  const sourceMap = new Map(PASSAGE_SOURCES.map((s) => [s.id, s]));
  const insertPassage = db.prepare(`
    INSERT OR IGNORE INTO passages
      (language, text, topic, difficulty, word_count, char_count, source_id, author, license, attribution_url, hash)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let insertedPassages = 0;
  for (const item of SEED_PASSAGES) {
    const cleaned = cleanPassageText(item.text, item.language);
    if (!cleaned.ok) continue;
    const src = sourceMap.get(item.source_id) || PASSAGE_SOURCES[0];
    const res = insertPassage.run(
      cleaned.language,
      cleaned.text,
      normalizeTopic(item.topic),
      normalizeDifficulty(item.difficulty, cleaned.text, cleaned.language),
      cleaned.wordCount,
      cleaned.charCount,
      src.id,
      item.author || src.attribution_text,
      src.license,
      item.attribution_url || src.source_url,
      cleaned.hash
    );
    if (res.changes > 0) insertedPassages += 1;
  }

  const upsertAch = db.prepare(`
    INSERT INTO achievements (code, title_en, title_fa, description_en, description_fa, icon, xp_reward)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(code) DO UPDATE SET
      title_en = excluded.title_en,
      title_fa = excluded.title_fa,
      description_en = excluded.description_en,
      description_fa = excluded.description_fa,
      icon = excluded.icon,
      xp_reward = excluded.xp_reward
  `);

  for (const ach of SEED_ACHIEVEMENTS) {
    upsertAch.run(
      ach.code,
      ach.title_en,
      ach.title_fa,
      ach.description_en,
      ach.description_fa,
      ach.icon,
      ach.xp_reward
    );
  }

  return { insertedPassages };
}

if (require.main === module) {
  const config = require("../config.js");
  const { openDatabase } = require("./connection.js");
  const cmd = process.argv[2] || "seed";
  const db = openDatabase(config.dbPath);
  if (cmd === "migrate") {
    runMigrations(db);
    console.log("Database migrations applied:", config.dbPath);
  } else {
    const info = seedDatabase(db);
    console.log(`Database seeded (${info.insertedPassages} new passages):`, config.dbPath);
  }
  db.close();
}

module.exports = { runMigrations, seedDatabase };
