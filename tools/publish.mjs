#!/usr/bin/env node
// 跟 publish.py 一樣：重算 SHA-256、api.json 版本加一、寫上說明。用法：node tools/publish.mjs "<更新說明>"
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const path = join(root, "api.json");
const m = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : { version: 0 };
m.version = (m.version | 0) + 1;
m.date = new Date().toISOString().slice(0, 10);
m.note = process.argv[2] || "";
m.files = Object.fromEntries(["hongguo-module.js", "patch.js"].map((n) => [n, { url: n, sha256: createHash("sha256").update(readFileSync(join(root, n))).digest("hex") }]));
m.minAppVersion ??= 1;
m.upstreams ??= ["OOIUa/hongguo-android", "jackotom/hongguo-drama", "Xanerix/guoapp@main:native/core"];
writeFileSync(path, JSON.stringify(m, null, 2) + "\n");
console.log(`api.json → v${m.version}`);
