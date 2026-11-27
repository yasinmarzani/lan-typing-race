"use strict";

/*
 * Bilingual Content Ingestion Pipeline
 * Supports importing open-licensed passages into the local SQLite database from:
 *   1. Wikimedia REST API (en.wikipedia.org & fa.wikipedia.org) — CC BY-SA 4.0
 *   2. Tatoeba TSV sentence exports (tatoeba.org) — CC BY 2.0 FR
 *   3. Local JSON / TSV files
 *
 * Usage:
 *   node server/content/importer.js --source=wikipedia --lang=both
 *   node server/content/importer.js --source=tatoeba --file=./path/to/sentences.tsv --lang=fa
 */

const fs = require("fs");
const path = require("path");
const config = require("../config.js");
const { openDatabase } = require("../db/connection.js");
const { seedDatabase } = require("../db/migrations.js");
const { RacerRepository } = require("../db/repository.js");
const {
  cleanPassageText,
  normalizeTopic,
  normalizeDifficulty
} = require("./text-cleaner.js");

const WIKIPEDIA_CURATED_TITLES = {
  en: [
    { title: "Photosynthesis", topic: "science" },
    { title: "Solar_System", topic: "science" },
    { title: "Computer_network", topic: "technology" },
    { title: "Algorithm", topic: "programming" },
    { title: "Typewriter", topic: "history" },
    { title: "Silk_Road", topic: "history" },
    { title: "Philosophy", topic: "philosophy" },
    { title: "Cognitive_psychology", topic: "psychology" },
    { title: "Persian_literature", topic: "literature" }
  ],
  fa: [
    { title: "فتوسنتز", topic: "science" },
    { title: "منظومه_شمسی", topic: "science" },
    { title: "شبکه_رایانه‌ای", topic: "technology" },
    { title: "الگوریتم", topic: "programming" },
    { title: "جاده_ابریشم", topic: "history" },
    { title: "فلسفه", topic: "philosophy" },
    { title: "روان‌شناسی_شناختی", topic: "psychology" },
    { title: "ادبیات_فارسی", topic: "literature" }
  ]
};

async function importFromWikipedia(repo, lang = "both") {
  const langs = lang === "both" ? ["en", "fa"] : [lang === "fa" ? "fa" : "en"];
  let imported = 0;
  let skipped = 0;

  for (const code of langs) {
    const entries = WIKIPEDIA_CURATED_TITLES[code] || [];
    const sourceId = code === "fa" ? "wikipedia-fa" : "wikipedia-en";
    const author =
      code === "fa"
        ? "مشارکت‌کنندگان ویکی‌پدیای فارسی"
        : "Wikipedia contributors";

    for (const item of entries) {
      const apiUrl = `https://${code}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(item.title)}`;
      try {
        const res = await fetch(apiUrl, {
          headers: {
            "User-Agent": "LanTypingRace/2.0 (Open-source bilingual typing game)"
          }
        });
        if (!res.ok) {
          skipped += 1;
          continue;
        }
        const json = await res.json();
        const cleaned = cleanPassageText(json.extract || "", code);
        if (!cleaned.ok) {
          skipped += 1;
          continue;
        }

        const attributionUrl =
          json.content_urls?.desktop?.page ||
          `https://${code}.wikipedia.org/wiki/${encodeURIComponent(item.title)}`;

        const inserted = repo.insertImportedPassage({
          language: code,
          text: cleaned.text,
          topic: normalizeTopic(item.topic),
          difficulty: normalizeDifficulty(null, cleaned.text, code),
          wordCount: cleaned.wordCount,
          charCount: cleaned.charCount,
          sourceId,
          author,
          license: "CC BY-SA 4.0",
          attributionUrl,
          hash: cleaned.hash
        });
        if (inserted) imported += 1;
        else skipped += 1;
      } catch (_err) {
        skipped += 1;
      }
    }
  }

  return { imported, skipped };
}

function importFromTatoebaTsv(repo, filePath, lang = "en", topic = "conversation") {
  const resolved = path.resolve(filePath);
  const raw = fs.readFileSync(resolved, "utf8");
  const lines = raw.split(/\r?\n/);

  const targetIso = lang === "fa" ? "pes" : "eng";
  const sentences = [];

  for (const line of lines) {
    if (!line.trim()) continue;
    const parts = line.split("\t");
    // Tatoeba sentences.csv format: id \t lang \t text
    if (parts.length >= 3 && (parts[1] === targetIso || parts[1] === lang)) {
      const s = parts[2].trim();
      if (s.length >= 25 && s.length <= 160) {
        sentences.push(s);
      }
    }
  }

  let imported = 0;
  let skipped = 0;
  // Bundle 3-4 short sentences into natural typing passages (150-350 chars)
  for (let i = 0; i < sentences.length; i += 3) {
    const combined = sentences.slice(i, i + 3).join(" ");
    const cleaned = cleanPassageText(combined, lang);
    if (!cleaned.ok) {
      skipped += 1;
      continue;
    }
    const inserted = repo.insertImportedPassage({
      language: lang,
      text: cleaned.text,
      topic: normalizeTopic(topic),
      difficulty: normalizeDifficulty(null, cleaned.text, lang),
      wordCount: cleaned.wordCount,
      charCount: cleaned.charCount,
      sourceId: "tatoeba",
      author: "Tatoeba Project contributors",
      license: "CC BY 2.0 FR",
      attributionUrl: "https://tatoeba.org/en/downloads",
      hash: cleaned.hash
    });
    if (inserted) imported += 1;
    else skipped += 1;
  }

  return { imported, skipped };
}

function parseCliArgs(argv) {
  const args = {};
  for (const token of argv) {
    if (token.startsWith("--")) {
      const [k, v] = token.slice(2).split("=");
      args[k] = v === undefined ? true : v;
    }
  }
  return args;
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  const db = openDatabase(config.dbPath);
  seedDatabase(db);
  const repo = new RacerRepository(db);

  const source = args.source || "wikipedia";
  const lang = args.lang || "both";

  if (source === "tatoeba") {
    if (!args.file) {
      console.error("Usage: node server/content/importer.js --source=tatoeba --file=sentences.tsv --lang=fa");
      process.exitCode = 1;
      db.close();
      return;
    }
    const result = importFromTatoebaTsv(repo, args.file, lang === "fa" ? "fa" : "en", args.topic || "conversation");
    console.log(`Tatoeba import finished: ${result.imported} imported, ${result.skipped} skipped.`);
  } else {
    const result = await importFromWikipedia(repo, lang);
    console.log(`Wikipedia import finished: ${result.imported} imported, ${result.skipped} skipped.`);
  }

  db.close();
}

if (require.main === module) {
  main();
}

module.exports = {
  importFromWikipedia,
  importFromTatoebaTsv,
  WIKIPEDIA_CURATED_TITLES
};
