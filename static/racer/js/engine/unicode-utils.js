/*
 * UnicodeUtils: bilingual Persian (FA) and English (EN) Unicode segmentation,
 * normalization, direction detection, and character comparison helpers.
 * UMD module: works in browsers (window.UnicodeUtils) and Node.js (require).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.UnicodeUtils = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const ZWNJ = "\u200C";

  // Persian/Arabic Yeh & Kaf normalization map
  const PERSIAN_CHAR_MAP = Object.freeze({
    "\u064A": "\u06CC", // Arabic Yeh ي -> Persian Yeh ی
    "\u0649": "\u06CC", // Alef Maksura ى -> Persian Yeh ی
    "\u0643": "\u06A9", // Arabic Kaf ك -> Persian Kaf ک
    "\u0629": "\u0647", // Teh Marbuta ة -> Heh ه
    "\u06C0": "\u0647\u200C\u06CC", // Heh with Yeh above ۀ -> ه‌ی
    "\u0640": ""        // Tatweel / Kashida (ornamental stretch)
  });

  // Numeral maps (Persian ۰-۹, Arabic-Indic ٠-٩ -> ASCII 0-9)
  const NUMERAL_TO_ASCII = Object.freeze({
    "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4",
    "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
    "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4",
    "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9"
  });

  const ASCII_TO_PERSIAN_NUMERAL = Object.freeze({
    "0": "۰", "1": "۱", "2": "۲", "3": "۳", "4": "۴",
    "5": "۵", "6": "۶", "7": "۷", "8": "۸", "9": "۹"
  });

  const PERSIAN_SCRIPT_RE = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;
  const COMBINING_MARK_RE = /^[\u0300-\u036F\u064B-\u065F\u0670\u06D6-\u06ED]$/;

  /**
   * Segments text into typeable Unicode graphemes while keeping ZWNJ (U+200C)
   * as an explicit standalone unit so Persian typists can type half-spaces
   * accurately without Intl.Segmenter swallowing ZWNJ into the preceding letter.
   */
  function segmentGraphemes(text, locale) {
    if (typeof text !== "string" || text.length === 0) return [];
    const nfc = text.normalize("NFC");
    const tokens = [];

    if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
      const seg = new Intl.Segmenter(locale || "und", { granularity: "grapheme" });
      for (const part of seg.segment(nfc)) {
        const g = part.segment;
        if (g.includes(ZWNJ) && g !== ZWNJ) {
          // Split out ZWNJ as an explicit typeable token while preserving order
          const pieces = g.split(ZWNJ);
          for (let i = 0; i < pieces.length; i++) {
            if (pieces[i].length > 0) tokens.push(pieces[i]);
            if (i < pieces.length - 1) tokens.push(ZWNJ);
          }
        } else {
          tokens.push(g);
        }
      }
      return tokens;
    }

    // Fallback for environments without Intl.Segmenter: group combining marks, isolate ZWNJ
    const cps = Array.from(nfc);
    for (let i = 0; i < cps.length; i++) {
      const ch = cps[i];
      if (ch === ZWNJ) {
        tokens.push(ZWNJ);
      } else if (COMBINING_MARK_RE.test(ch) && tokens.length > 0 && tokens[tokens.length - 1] !== ZWNJ) {
        tokens[tokens.length - 1] += ch;
      } else {
        tokens.push(ch);
      }
    }
    return tokens;
  }

  /**
   * Normalizes Persian text for storage/display while strictly preserving ZWNJ,
   * punctuation, and intentional diacritics.
   */
  function normalizePersianDisplay(text) {
    if (typeof text !== "string") return "";
    let out = text.normalize("NFC");
    out = out
      .replace(/\u064A/g, "\u06CC") // Arabic Yeh -> Persian Yeh
      .replace(/\u0649/g, "\u06CC") // Alef Maksura -> Persian Yeh
      .replace(/\u0643/g, "\u06A9") // Arabic Kaf -> Persian Kaf
      .replace(/\u200C{2,}/g, ZWNJ) // Collapse duplicate consecutive ZWNJs
      .replace(/[ \t]+\u200C/g, ZWNJ)
      .replace(/\u200C[ \t]+/g, ZWNJ);
    return out;
  }

  /**
   * Normalizes a single grapheme or string for comparison between target and typed input.
   * Never mutates the original displayed passage text.
   */
  function normalizeForComparison(str, options) {
    const opts = options || {};
    const language = opts.language || "en";
    const caseSensitive = opts.caseSensitive !== undefined ? Boolean(opts.caseSensitive) : true;
    const normalizePersian = opts.normalizePersian !== undefined ? Boolean(opts.normalizePersian) : true;
    const normalizeNumerals = opts.normalizeNumerals !== undefined ? Boolean(opts.normalizeNumerals) : true;

    let out = String(str).normalize("NFC");

    if (normalizePersian && (language === "fa" || PERSIAN_SCRIPT_RE.test(out))) {
      let mapped = "";
      for (const ch of out) {
        if (ch === ZWNJ) {
          // Never strip ZWNJ
          mapped += ZWNJ;
        } else if (Object.prototype.hasOwnProperty.call(PERSIAN_CHAR_MAP, ch)) {
          mapped += PERSIAN_CHAR_MAP[ch];
        } else {
          mapped += ch;
        }
      }
      out = mapped;
    }

    if (normalizeNumerals) {
      let numOut = "";
      for (const ch of out) {
        numOut += NUMERAL_TO_ASCII[ch] || ch;
      }
      out = numOut;
    }

    if (!caseSensitive) {
      out = out.toLowerCase();
    }

    return out;
  }

  function detectLanguage(text) {
    if (typeof text !== "string" || !text.trim()) return "en";
    const persianMatches = text.match(/[\u0600-\u06FF]/g);
    const latinMatches = text.match(/[A-Za-z]/g);
    const faCount = persianMatches ? persianMatches.length : 0;
    const enCount = latinMatches ? latinMatches.length : 0;
    return faCount > enCount ? "fa" : "en";
  }

  function getDirection(lang) {
    return lang === "fa" ? "rtl" : "ltr";
  }

  function toPersianDigits(value) {
    return String(value).replace(/[0-9]/g, (d) => ASCII_TO_PERSIAN_NUMERAL[d] || d);
  }

  function isWordSeparator(token) {
    return token === " " || token === "\t" || token === "\n";
  }

  return {
    ZWNJ,
    segmentGraphemes,
    normalizePersianDisplay,
    normalizeForComparison,
    detectLanguage,
    getDirection,
    toPersianDigits,
    isWordSeparator
  };
});
