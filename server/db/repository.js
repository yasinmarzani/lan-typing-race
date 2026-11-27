"use strict";

const crypto = require("crypto");
const { generateSessionToken, hashToken, sanitizePlayerName } = require("../security.js");

function computeLevel(xp) {
  return Math.max(1, Math.floor(Math.sqrt(Math.max(0, xp) / 80)) + 1);
}

function todayUtcDate() {
  return new Date().toISOString().slice(0, 10);
}

function previousUtcDate(dateStr) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

class RacerRepository {
  constructor(db) {
    this.db = db;
  }

  // ==================== PASSAGES & SOURCES ====================

  listSources() {
    return this.db.prepare("SELECT * FROM passage_sources ORDER BY id").all();
  }

  listPassages({ language, topic, difficulty, length, limit = 50 } = {}) {
    const clauses = [];
    const params = [];

    if (language && language !== "all") {
      clauses.push("p.language = ?");
      params.push(language);
    }
    if (topic && topic !== "any" && topic !== "all") {
      clauses.push("p.topic = ?");
      params.push(topic);
    }
    if (difficulty && difficulty !== "any" && difficulty !== "all") {
      clauses.push("p.difficulty = ?");
      params.push(difficulty);
    }
    if (length === "short") {
      clauses.push("p.char_count <= 210");
    } else if (length === "medium") {
      clauses.push("p.char_count > 160 AND p.char_count <= 340");
    } else if (length === "long") {
      clauses.push("p.char_count >= 250");
    }

    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    params.push(Math.max(1, Math.min(200, Number(limit) || 50)));

    return this.db
      .prepare(`
        SELECT p.*, s.name AS source_name, s.attribution_text, s.license_url
        FROM passages p
        JOIN passage_sources s ON s.id = p.source_id
        ${where}
        ORDER BY p.id ASC
        LIMIT ?
      `)
      .all(...params);
  }

  getPassageById(id) {
    return this.db
      .prepare(`
        SELECT p.*, s.name AS source_name, s.attribution_text, s.license_url
        FROM passages p
        JOIN passage_sources s ON s.id = p.source_id
        WHERE p.id = ?
      `)
      .get(Number(id));
  }

  pickRandomPassage({ language = "en", topic = "any", difficulty = "any", length = "any", excludeId = null } = {}) {
    const lang = language === "fa" ? "fa" : "en";
    // Progressive relaxation so a race always finds a high-quality local passage
    const attempts = [
      { language: lang, topic, difficulty, length },
      { language: lang, topic, difficulty, length: "any" },
      { language: lang, topic, difficulty: "any", length: "any" },
      { language: lang, topic: "any", difficulty: "any", length: "any" }
    ];

    for (const filter of attempts) {
      let candidates = this.listPassages({ ...filter, limit: 200 });
      if (excludeId && candidates.length > 1) {
        candidates = candidates.filter((p) => p.id !== excludeId);
      }
      if (candidates.length > 0) {
        return candidates[Math.floor(Math.random() * candidates.length)];
      }
    }
    return null;
  }

  getDailyChallenge(language = "en", dateStr = todayUtcDate()) {
    const lang = language === "fa" ? "fa" : "en";
    const existing = this.db
      .prepare(`
        SELECT dc.challenge_date, dc.language, p.*, s.name AS source_name, s.attribution_text, s.license_url
        FROM daily_challenges dc
        JOIN passages p ON p.id = dc.passage_id
        JOIN passage_sources s ON s.id = p.source_id
        WHERE dc.challenge_date = ? AND dc.language = ?
      `)
      .get(dateStr, lang);

    if (existing) return existing;

    const all = this.listPassages({ language: lang, limit: 200 });
    if (all.length === 0) return null;

    // Deterministic daily selection based on UTC date + language
    const seed = crypto.createHash("sha256").update(`${dateStr}:${lang}`).digest().readUInt32BE(0);
    const chosen = all[seed % all.length];

    this.db
      .prepare("INSERT OR IGNORE INTO daily_challenges (challenge_date, language, passage_id) VALUES (?, ?, ?)")
      .run(dateStr, lang, chosen.id);

    return {
      challenge_date: dateStr,
      ...chosen
    };
  }

  // ==================== PLAYERS & GUEST SESSIONS ====================

  createOrRestorePlayer({ token, displayName } = {}) {
    if (token) {
      const existing = this.getPlayerByToken(token);
      if (existing) {
        this.db
          .prepare("UPDATE players SET last_seen_at = datetime('now') WHERE id = ?")
          .run(existing.id);
        return { player: existing, sessionToken: token, isNew: false };
      }
    }

    const id = `pl_${crypto.randomBytes(8).toString("hex")}`;
    const sessionToken = generateSessionToken();
    const tokenHash = hashToken(sessionToken);
    const cleanName = sanitizePlayerName(displayName || "Racer");

    this.db
      .prepare(
        "INSERT INTO players (id, guest_token_hash, display_name) VALUES (?, ?, ?)"
      )
      .run(id, tokenHash, cleanName);

    this.db
      .prepare("INSERT INTO player_statistics (player_id) VALUES (?)")
      .run(id);

    const player = this.getPlayerById(id);
    return { player, sessionToken, isNew: true };
  }

  getPlayerByToken(token) {
    if (!token || typeof token !== "string") return null;
    const tokenHash = hashToken(token);
    return this.db
      .prepare(`
        SELECT p.id, p.display_name, p.preferred_ui_lang, p.preferred_theme, p.created_at, p.last_seen_at,
               s.total_races, s.total_wins, s.total_losses, s.best_wpm, s.avg_wpm, s.avg_accuracy,
               s.best_wpm_en, s.best_wpm_fa, s.races_en, s.races_fa, s.total_chars_typed,
               s.xp, s.level, s.elo_rating, s.current_streak, s.best_streak, s.last_race_date
        FROM players p
        JOIN player_statistics s ON s.player_id = p.id
        WHERE p.guest_token_hash = ?
      `)
      .get(tokenHash);
  }

  getPlayerById(id) {
    return this.db
      .prepare(`
        SELECT p.id, p.display_name, p.preferred_ui_lang, p.preferred_theme, p.created_at, p.last_seen_at,
               s.total_races, s.total_wins, s.total_losses, s.best_wpm, s.avg_wpm, s.avg_accuracy,
               s.best_wpm_en, s.best_wpm_fa, s.races_en, s.races_fa, s.total_chars_typed,
               s.xp, s.level, s.elo_rating, s.current_streak, s.best_streak, s.last_race_date
        FROM players p
        JOIN player_statistics s ON s.player_id = p.id
        WHERE p.id = ?
      `)
      .get(id);
  }

  updatePlayerProfile(playerId, { displayName, preferredUiLang, preferredTheme } = {}) {
    const sets = ["last_seen_at = datetime('now')"];
    const params = [];

    if (displayName !== undefined) {
      sets.push("display_name = ?");
      params.push(sanitizePlayerName(displayName));
    }
    if (preferredUiLang === "en" || preferredUiLang === "fa") {
      sets.push("preferred_ui_lang = ?");
      params.push(preferredUiLang);
    }
    if (preferredTheme === "classic" || preferredTheme === "dark") {
      sets.push("preferred_theme = ?");
      params.push(preferredTheme);
    }

    params.push(playerId);
    this.db.prepare(`UPDATE players SET ${sets.join(", ")} WHERE id = ?`).run(...params);
    return this.getPlayerById(playerId);
  }

  // ==================== RACE RECORDING, XP, ELO & ACHIEVEMENTS ====================

  recordRaceCompletion({
    raceId,
    roomCode,
    mode,
    language,
    passageId,
    difficulty,
    topic,
    durationLimitMs,
    startedAt,
    finishedAt,
    results
  }) {
    if (!Array.isArray(results) || results.length === 0) return { unlockedByPlayer: {} };

    const validResults = results.filter((r) => r.playerId);
    if (validResults.length === 0) return { unlockedByPlayer: {} };

    // Sort authoritative standings: finished first, then higher progress, then higher WPM, then faster time
    validResults.sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (b.progress !== a.progress) return b.progress - a.progress;
      if (b.wpm !== a.wpm) return b.wpm - a.wpm;
      return a.elapsedMs - b.elapsedMs;
    });

    const isMultiplayerCompetitive = validResults.length >= 2;
    const winner = validResults[0]?.finished ? validResults[0] : null;
    const today = todayUtcDate();
    const yesterday = previousUtcDate(today);

    // Pre-fetch current Elo for multiplayer Elo delta calculation
    const eloBefore = new Map();
    for (const r of validResults) {
      const p = this.getPlayerById(r.playerId);
      eloBefore.set(r.playerId, p ? p.elo_rating : 1200);
    }

    const avgOpponentElo = (playerId) => {
      const others = validResults.filter((r) => r.playerId !== playerId);
      if (others.length === 0) return 1200;
      const sum = others.reduce((acc, o) => acc + (eloBefore.get(o.playerId) || 1200), 0);
      return sum / others.length;
    };

    const unlockedByPlayer = {};

    this.db.exec("BEGIN");
    try {
      this.db
        .prepare(`
          INSERT INTO race_history
            (id, room_code, mode, language, passage_id, difficulty, topic, duration_limit_ms, started_at, finished_at, player_count, winner_player_id)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          raceId,
          roomCode,
          mode,
          language,
          passageId || null,
          difficulty || "medium",
          topic || "general",
          durationLimitMs || null,
          startedAt,
          finishedAt,
          validResults.length,
          winner ? winner.playerId : null
        );

      const insertResult = this.db.prepare(`
        INSERT INTO race_results
          (race_id, player_id, player_name, language, mode, rank, wpm, raw_wpm, cpm, accuracy, error_rate, consistency,
           correct_chars, incorrect_keystrokes, total_attempts, progress, elapsed_ms, finished, xp_earned, elo_delta)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (let i = 0; i < validResults.length; i++) {
        const r = validResults[i];
        const rank = i + 1;
        r.rank = rank;

        const statsRow = this.db
          .prepare("SELECT * FROM player_statistics WHERE player_id = ?")
          .get(r.playerId);
        if (!statsRow) continue;

        // Calculate XP: base completion + speed bonus + accuracy bonus + multiplayer rank bonus
        let xpEarned = r.finished ? 25 : 8;
        xpEarned += Math.min(60, Math.round((r.wpm || 0) * 0.5));
        if ((r.accuracy || 0) >= 95) xpEarned += 15;
        if (isMultiplayerCompetitive && rank === 1 && r.finished) xpEarned += 30;
        r.xpEarned = xpEarned;

        // Calculate Elo delta for 2+ player races
        let eloDelta = 0;
        if (isMultiplayerCompetitive && r.finished) {
          const myElo = eloBefore.get(r.playerId) || 1200;
          const oppElo = avgOpponentElo(r.playerId);
          const expected = 1 / (1 + Math.pow(10, (oppElo - myElo) / 400));
          const actual =
            validResults.length > 1
              ? (validResults.length - rank) / (validResults.length - 1)
              : 0.5;
          eloDelta = Math.round(28 * (actual - expected));
        }
        r.eloDelta = eloDelta;

        insertResult.run(
          raceId,
          r.playerId,
          r.playerName,
          language,
          mode,
          rank,
          Number((r.wpm || 0).toFixed(2)),
          Number((r.rawWpm || 0).toFixed(2)),
          Number((r.cpm || 0).toFixed(2)),
          Number((r.accuracy || 0).toFixed(2)),
          Number((r.errorRate || 0).toFixed(2)),
          r.consistency === null || r.consistency === undefined ? null : Number(r.consistency.toFixed(1)),
          Math.round(r.correctChars || 0),
          Math.round(r.incorrectKeystrokes || 0),
          Math.round(r.totalAttempts || 0),
          Number((r.progress || 0).toFixed(4)),
          Math.round(r.elapsedMs || 0),
          r.finished ? 1 : 0,
          xpEarned,
          eloDelta
        );

        // Update player aggregate statistics
        const prevRaces = statsRow.total_races;
        const nextRaces = prevRaces + 1;
        const nextAvgWpm = (statsRow.avg_wpm * prevRaces + (r.wpm || 0)) / nextRaces;
        const nextAvgAcc = (statsRow.avg_accuracy * prevRaces + (r.accuracy || 0)) / nextRaces;
        const nextBestWpm = r.finished ? Math.max(statsRow.best_wpm, r.wpm || 0) : statsRow.best_wpm;
        const nextBestEn =
          language === "en" && r.finished
            ? Math.max(statsRow.best_wpm_en, r.wpm || 0)
            : statsRow.best_wpm_en;
        const nextBestFa =
          language === "fa" && r.finished
            ? Math.max(statsRow.best_wpm_fa, r.wpm || 0)
            : statsRow.best_wpm_fa;
        const nextRacesEn = statsRow.races_en + (language === "en" && r.finished ? 1 : 0);
        const nextRacesFa = statsRow.races_fa + (language === "fa" && r.finished ? 1 : 0);

        const won = isMultiplayerCompetitive && rank === 1 && r.finished;
        const lost = isMultiplayerCompetitive && rank > 1;
        const nextWins = statsRow.total_wins + (won ? 1 : 0);
        const nextLosses = statsRow.total_losses + (lost ? 1 : 0);

        // Streak tracking by UTC day
        let nextStreak = statsRow.current_streak;
        if (statsRow.last_race_date === today) {
          nextStreak = Math.max(1, statsRow.current_streak);
        } else if (statsRow.last_race_date === yesterday) {
          nextStreak = statsRow.current_streak + 1;
        } else {
          nextStreak = 1;
        }
        const nextBestStreak = Math.max(statsRow.best_streak, nextStreak);

        let totalXp = statsRow.xp + xpEarned;
        const nextElo = Math.max(600, statsRow.elo_rating + eloDelta);

        // Evaluate achievements
        const unlocked = this._unlockAchievementsForPlayer(r.playerId, {
          finished: r.finished,
          wpm: r.wpm || 0,
          accuracy: r.accuracy || 0,
          totalRaces: nextRaces,
          wonMultiplayer: won,
          racesEn: nextRacesEn,
          racesFa: nextRacesFa,
          streak: nextStreak
        });

        for (const ach of unlocked) {
          totalXp += ach.xp_reward;
        }
        unlockedByPlayer[r.playerId] = unlocked;
        r.newAchievements = unlocked;

        const nextLevel = computeLevel(totalXp);

        this.db
          .prepare(`
            UPDATE player_statistics SET
              total_races = ?,
              total_wins = ?,
              total_losses = ?,
              best_wpm = ?,
              avg_wpm = ?,
              avg_accuracy = ?,
              best_wpm_en = ?,
              best_wpm_fa = ?,
              races_en = ?,
              races_fa = ?,
              total_chars_typed = ?,
              xp = ?,
              level = ?,
              elo_rating = ?,
              current_streak = ?,
              best_streak = ?,
              last_race_date = ?
            WHERE player_id = ?
          `)
          .run(
            nextRaces,
            nextWins,
            nextLosses,
            Number(nextBestWpm.toFixed(2)),
            Number(nextAvgWpm.toFixed(2)),
            Number(nextAvgAcc.toFixed(2)),
            Number(nextBestEn.toFixed(2)),
            Number(nextBestFa.toFixed(2)),
            nextRacesEn,
            nextRacesFa,
            statsRow.total_chars_typed + Math.round(r.correctChars || 0),
            totalXp,
            nextLevel,
            nextElo,
            nextStreak,
            nextBestStreak,
            today,
            r.playerId
          );
      }

      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }

    return { unlockedByPlayer };
  }

  _unlockAchievementsForPlayer(playerId, ctx) {
    const candidates = [];
    if (ctx.finished) candidates.push("first_race");
    if (ctx.finished && ctx.wpm >= 60) candidates.push("speed_60");
    if (ctx.finished && ctx.wpm >= 90) candidates.push("speed_90");
    if (ctx.finished && ctx.accuracy >= 100) candidates.push("perfectionist");
    if (ctx.racesEn >= 1 && ctx.racesFa >= 1) candidates.push("bilingual_racer");
    if (ctx.wonMultiplayer) candidates.push("multiplayer_win");
    if (ctx.streak >= 3) candidates.push("streak_3");
    if (ctx.totalRaces >= 10) candidates.push("veteran_10");

    if (candidates.length === 0) return [];

    const newlyUnlocked = [];
    const getAch = this.db.prepare("SELECT * FROM achievements WHERE code = ?");
    const insertUnlock = this.db.prepare(
      "INSERT OR IGNORE INTO player_achievements (player_id, achievement_id) VALUES (?, ?)"
    );

    for (const code of candidates) {
      const ach = getAch.get(code);
      if (!ach) continue;
      const res = insertUnlock.run(playerId, ach.id);
      if (res.changes > 0) {
        newlyUnlocked.push(ach);
      }
    }
    return newlyUnlocked;
  }

  // ==================== LEADERBOARDS & PROFILES ====================

  getLeaderboard({ scope = "global", language = "all", mode = "all", limit = 25 } = {}) {
    const clauses = ["rr.finished = 1"];
    const params = [];

    if (language === "en" || language === "fa") {
      clauses.push("rr.language = ?");
      params.push(language);
    }
    if (mode && mode !== "all") {
      clauses.push("rr.mode = ?");
      params.push(mode);
    }
    if (scope === "daily") {
      clauses.push("date(rr.created_at) = date('now')");
    } else if (scope === "weekly") {
      clauses.push("rr.created_at >= datetime('now', '-7 days')");
    }

    const where = clauses.join(" AND ");
    params.push(Math.max(1, Math.min(100, Number(limit) || 25)));

    return this.db
      .prepare(`
        SELECT
          rr.player_id,
          p.display_name AS player_name,
          ps.level,
          ps.elo_rating,
          MAX(rr.wpm) AS best_wpm,
          ROUND(AVG(rr.accuracy), 1) AS avg_accuracy,
          MAX(rr.cpm) AS best_cpm,
          COUNT(*) AS races_count,
          MAX(rr.created_at) AS last_race_at
        FROM race_results rr
        JOIN players p ON p.id = rr.player_id
        JOIN player_statistics ps ON ps.player_id = rr.player_id
        WHERE ${where}
        GROUP BY rr.player_id
        ORDER BY best_wpm DESC, avg_accuracy DESC
        LIMIT ?
      `)
      .all(...params);
  }

  getPlayerHistory(playerId, limit = 25) {
    return this.db
      .prepare(`
        SELECT rr.*, rh.room_code, rh.topic, rh.difficulty, rh.player_count
        FROM race_results rr
        JOIN race_history rh ON rh.id = rr.race_id
        WHERE rr.player_id = ?
        ORDER BY rr.created_at DESC
        LIMIT ?
      `)
      .all(playerId, Math.max(1, Math.min(100, Number(limit) || 25)));
  }

  getPlayerAchievements(playerId) {
    return this.db
      .prepare(`
        SELECT a.*, pa.unlocked_at
        FROM achievements a
        LEFT JOIN player_achievements pa
          ON pa.achievement_id = a.id AND pa.player_id = ?
        ORDER BY pa.unlocked_at DESC, a.id ASC
      `)
      .all(playerId);
  }

  getHeadToHeadStats(playerId, limit = 10) {
    return this.db
      .prepare(`
        SELECT
          opp.player_id AS opponent_id,
          p.display_name AS opponent_name,
          COUNT(*) AS matches,
          SUM(CASE WHEN me.rank < opp.rank THEN 1 ELSE 0 END) AS wins,
          SUM(CASE WHEN me.rank > opp.rank THEN 1 ELSE 0 END) AS losses
        FROM race_results me
        JOIN race_results opp ON opp.race_id = me.race_id AND opp.player_id != me.player_id
        JOIN players p ON p.id = opp.player_id
        WHERE me.player_id = ?
        GROUP BY opp.player_id
        ORDER BY matches DESC
        LIMIT ?
      `)
      .all(playerId, Math.max(1, Math.min(25, Number(limit) || 10)));
  }

  insertImportedPassage({
    language,
    text,
    topic,
    difficulty,
    wordCount,
    charCount,
    sourceId,
    author,
    license,
    attributionUrl,
    hash
  }) {
    const res = this.db
      .prepare(`
        INSERT OR IGNORE INTO passages
          (language, text, topic, difficulty, word_count, char_count, source_id, author, license, attribution_url, hash)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        language,
        text,
        topic,
        difficulty,
        wordCount,
        charCount,
        sourceId,
        author || "",
        license,
        attributionUrl,
        hash
      );
    return res.changes > 0;
  }
}

module.exports = { RacerRepository, computeLevel };
