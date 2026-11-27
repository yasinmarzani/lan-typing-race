"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const dirs = ["server", "static", "tests", "scripts"];
const files = [];

function walk(dirPath) {
  if (!fs.existsSync(dirPath)) return;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.isFile() && entry.name.endsWith(".js")) files.push(full);
  }
}

for (const d of dirs) walk(path.join(root, d));

let failed = 0;
for (const file of files) {
  const res = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
  if (res.status !== 0) {
    failed += 1;
    console.error(`Syntax error in ${path.relative(root, file)}:\n${res.stderr}`);
  }
}

if (failed > 0) {
  console.error(`Verification failed: ${failed} file(s) with syntax errors.`);
  process.exit(1);
}

console.log(`Verified ${files.length} JavaScript files with zero syntax errors.`);
