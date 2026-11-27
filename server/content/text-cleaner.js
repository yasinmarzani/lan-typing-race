"use strict";

const crypto = require("crypto");
const UnicodeUtils = require("../../static/racer/js/engine/unicode-utils.js");

const VALID_TOPICS = new Set([
  "science",
  "technology",
  "programming",
  "philosophy",
  "literature",
  "history",
  "psychology",
  "general",
  "conversation"
]);

const VALID_DIFFICULTIES = new Set(["easy", "medium", "hard"]);

const BOILERPLATE_PATTERNS = [
  /\[edit\]/gi,
  /\[\d+\]/g,
  /\[citation needed\]/gi,
  /\[نیازمند منبع\]/g,
  /https?:\/\/\S+/gi,
  /www\.\S+/gi,
  /Jump to navigation|Jump to search/gi,
  /پرش به ناوبری|پرش به جستجو/g
];

// Detects replacement chars, control chars, or excessive broken/Mojibake sequences
const CORRUPTED_UNICODE_RE = /[\uFFFD\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

function stripHtmlAndBoilerplate(raw) {
  let text = String(raw || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'")
    .replace(/\u00A0/g, " ");

  for (const pattern of BOILERPLATE_PATTERNS) {
    text = text.replace(pattern, " ");
  }

  return text
    .replace(/\r\n?/g, "\n")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanPassageText(raw, language) {
  if (typeof raw !== "string") return { ok: false, reason: "not_string" };
  let text = stripHtmlAndBoilerplate(raw).normalize("NFC");

  if (CORRUPTED_UNICODE_RE.test(text)) {
    return { ok: false, reason: "corrupted_unicode" };
  }

  const lang = language || UnicodeUtils.detectLanguage(text);
  if (lang === "fa") {
    text = UnicodeUtils.normalizePersianDisplay(text);
    // Reject samples with too little Persian script
    const faChars = (text.match(/[\u0600-\u06FF]/g) || []).length;
    if (faChars < text.length * 0.5) {
      return { ok: false, reason: "insufficient_persian_script" };
    }
  } else {
    // Normalize curly quotes/dashes to standard keyboard characters so English typing is pleasant
    text = text
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, "\"")
      .replace(/[\u2013\u2014]/g, "-")
      .replace(/\u2026/g, "...");
    const latinChars = (text.match(/[A-Za-z]/g) || []).length;
    if (latinChars < text.length * 0.5) {
      return { ok: false, reason: "insufficient_latin_script" };
    }
  }

  const graphemes = UnicodeUtils.segmentGraphemes(text, lang);
  const charCount = graphemes.length;
  if (charCount < 60) return { ok: false, reason: "too_short" };
  if (charCount > 700) {
    // Trim cleanly to the last sentence boundary <= 650 chars
    const slice = text.slice(0, 650);
    const lastStop = Math.max(
      slice.lastIndexOf(". "),
      slice.lastIndexOf("؟ "),
      slice.lastIndexOf("! "),
      slice.lastIndexOf(".")
    );
    if (lastStop >= 120) {
      text = slice.slice(0, lastStop + 1).trim();
    } else {
      return { ok: false, reason: "too_long" };
    }
  }

  const finalGraphemes = UnicodeUtils.segmentGraphemes(text, lang);
  const words = text.split(/\s+/).filter(Boolean);

  return {
    ok: true,
    language: lang,
    text,
    wordCount: words.length,
    charCount: finalGraphemes.length,
    hash: hashPassage(lang, text)
  };
}

function estimateDifficulty(text, language) {
  const graphemes = UnicodeUtils.segmentGraphemes(text, language);
  const words = text.split(/\s+/).filter(Boolean);
  const avgWordLen = words.length ? graphemes.length / words.length : 5;
  const punctuationCount = (text.match(/[.,;:!?'"()\-،؛؟«»۰-۹0-9\u200C]/g) || []).length;
  const punctRatio = graphemes.length ? punctuationCount / graphemes.length : 0;

  if (graphemes.length >= 280 || avgWordLen >= 6.4 || punctRatio >= 0.09) {
    return "hard";
  }
  if (graphemes.length >= 165 || avgWordLen >= 5.2 || punctRatio >= 0.045) {
    return "medium";
  }
  return "easy";
}

function hashPassage(language, text) {
  return crypto
    .createHash("sha256")
    .update(`${language}:${UnicodeUtils.normalizeForComparison(text, { language, caseSensitive: false })}`)
    .digest("hex");
}

function normalizeTopic(topic) {
  const t = String(topic || "general").toLowerCase().trim();
  return VALID_TOPICS.has(t) ? t : "general";
}

function normalizeDifficulty(diff, text, lang) {
  const d = String(diff || "").toLowerCase().trim();
  return VALID_DIFFICULTIES.has(d) ? d : estimateDifficulty(text, lang);
}

module.exports = {
  VALID_TOPICS,
  VALID_DIFFICULTIES,
  stripHtmlAndBoilerplate,
  cleanPassageText,
  estimateDifficulty,
  hashPassage,
  normalizeTopic,
  normalizeDifficulty
};
