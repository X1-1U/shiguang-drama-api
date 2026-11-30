#!/usr/bin/env node
// 看上游有沒有新提交（讀 GitHub commits.atom，不吃 API 次數）。
// 用法：node tools/upstream.mjs          → 印出新提交（JSON 陣列），沒有就印 []
//       node tools/upstream.mjs --update → 把 upstream-seen.json 更新成各上游最新提交
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const seenPath = join(root, "upstream-seen.json");
const seen = JSON.parse(readFileSync(seenPath, "utf8"));
const manifest = JSON.parse(readFileSync(join(root, "api.json"), "utf8"));
const entries = manifest.upstreams?.length ? manifest.upstreams : Object.keys(seen);

function feedUrl(entry) {
  const m = /^([\w.-]+\/[\w.-]+)(?:@([\w.-]+):(.+))?$/.exec(entry);
  if (!m) return null;
  return m[3] ? `https://github.com/${m[1]}/commits/${m[2]}/${m[3]}.atom` : `https://github.com/${m[1]}/commits.atom`;
}

const fresh = [];
const latest = {};
for (const entry of entries) {
  const url = feedUrl(entry);
  if (!url) continue;
  let text;
  try {
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 duanju-maint" }, signal: AbortSignal.timeout(20000) });
    if (!res.ok) continue;
    text = await res.text();
  } catch { continue; }
  const commits = [...text.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => ({
    sha: /Commit\/([0-9a-f]{40})/.exec(e)?.[1],
    title: (/<title>\s*([\s\S]*?)\s*<\/title>/.exec(e)?.[1] || "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'"),
    date: /<updated>([^<]+)<\/updated>/.exec(e)?.[1]?.slice(0, 10) || "",
  })).filter((c) => c.sha);
  if (!commits.length) continue;
  latest[entry] = commits[0].sha;
  const index = commits.findIndex((c) => c.sha === seen[entry]);
  // 記錄的提交不在最近 20 筆裡時，全部算新的
  const news = index === -1 ? (seen[entry] ? commits : []) : commits.slice(0, index);
  for (const c of news) fresh.push({ upstream: entry, ...c });
}

if (process.argv.includes("--update")) {
  const next = { ...seen, ...latest };
  if (JSON.stringify(next) !== JSON.stringify(seen)) writeFileSync(seenPath, JSON.stringify(next, null, 2) + "\n");
} else {
  console.log(JSON.stringify(fresh, null, 2));
}
