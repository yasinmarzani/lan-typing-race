"use strict";

const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");

function openDatabase(dbPath) {
  const target = dbPath || ":memory:";
  if (target !== ":memory:") {
    const dir = path.dirname(path.resolve(target));
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
  const db = new DatabaseSync(target);
  db.exec("PRAGMA foreign_keys = ON;");
  if (target !== ":memory:") {
    db.exec("PRAGMA journal_mode = WAL;");
    db.exec("PRAGMA synchronous = NORMAL;");
  }
  return db;
}

module.exports = { openDatabase };
