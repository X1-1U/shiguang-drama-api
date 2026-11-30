#!/usr/bin/env node
// 接口健康檢測（電腦版）：用跟手機 App 同一份接口包（hongguo-module.js + patch.js）
// 走一遍 目錄 → 詳情 → 分集 → 播放地址 → 下載影片開頭。全部通過 exit 0，否則 exit 1。
// 用法：node tools/check.mjs [接口包資料夾，預設倉庫根目錄]
// 給定時自動任務用：改完 patch.js 後跑這支確認真的能播，才發佈新接口包。
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const here = dirname(fileURLToPath(import.meta.url));
const packDir = process.argv[2] || join(here, "..");

// ── 載入接口包，提供跟 App 一樣的 host 函式 ──
const ctx = vm.createContext({ console, Uint8Array, Float32Array, Math, JSON, Date, Object, Array, String, Number, parseInt });
ctx.host = {
  md5: (b) => new Uint8Array(createHash("md5").update(Buffer.from(b)).digest()),
  randomBytes: (n) => new Uint8Array(randomBytes(Math.max(0, Math.min(n, 4096)))),
  utf8Encode: (s) => new Uint8Array(Buffer.from(String(s), "utf8")),
  utf8Decode: (b) => Buffer.from(b).toString("utf8"),
  hexEncode: (b) => Buffer.from(b).toString("hex"),
  hexDecode: (s) => new Uint8Array(Buffer.from(String(s), "hex")),
  base64Encode: (b) => Buffer.from(b).toString("base64"),
  base64Decode: (s) => new Uint8Array(Buffer.from(String(s), "base64")),
};
vm.runInContext("var module = { exports: {} }; var exports = module.exports;", ctx);
vm.runInContext(readFileSync(join(packDir, "hongguo-module.js"), "utf8"), ctx, { filename: "hongguo-module.js" });
vm.runInContext(readFileSync(join(packDir, "patch.js"), "utf8"), ctx, { filename: "patch.js" });
const cfg = JSON.parse(vm.runInContext("JSON.stringify(__shiguangConfig)", ctx));
const sign = (base, dev, body, extra = {}) => {
  const out = JSON.parse(ctx.__shiguangSign(base, dev.device, dev.install, dev.cdid, dev.egdi, body, extra, Date.now()));
  if (body === null) { delete out.headers["X-SS-STUB"]; delete out.headers["Content-Type"]; }
  return out;
};

const WEB_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36";
async function fetchText(url, init = {}, timeout = 20000) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeout) });
  return { status: res.status, text: await res.text() };
}

// ── 網站：目錄與詳情（_ROUTER_DATA） ──
function routerData(html) {
  const m = /(?:window\.)?_ROUTER_DATA\s*=\s*/.exec(html);
  if (!m) throw new Error("頁面沒有 _ROUTER_DATA");
  let i = m.index + m[0].length, depth = 0, inStr = false, esc = false;
  const start = i;
  for (; i < html.length; i++) {
    const c = html[i];
    if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; }
    else if (c === '"') inStr = true; else if (c === "{") depth++; else if (c === "}" && --depth === 0) return JSON.parse(html.slice(start, i + 1));
  }
  throw new Error("_ROUTER_DATA 不完整");
}
async function page(path, prefix) {
  const { status, text } = await fetchText(cfg.webBase + path, { headers: { "User-Agent": WEB_UA, Referer: cfg.webBase + "/", "Accept-Language": "zh-CN,zh;q=0.9" } });
  if (status !== 200) throw new Error(`HTTP ${status}`);
  const loader = routerData(text).loaderData || {};
  const key = Object.keys(loader).sort().find((k) => k.startsWith(prefix) && loader[k]);
  if (!key) throw new Error("頁面結構變了");
  return loader[key];
}

// ── App 端：註冊裝置、啟用 ──
async function register() {
  const cdid = randomUUID();
  const header = {
    display_name: "红果免费短剧", aid: 8662, app_version: "7.3.5.32", version_code: 73532, manifest_version_code: 73532,
    update_version_code: 73532, channel: "update_64", package: "com.phoenix.read", app_language: "zh", os: "Android",
    os_version: "16", os_api: 36, device_model: "25053RT47C", device_brand: "Redmi", device_manufacturer: "Xiaomi",
    cpu_abi: "arm64-v8a", density_dpi: 520, display_density: "xxhdpi", resolution: "2772x1280", language: "zh", timezone: 8,
    access: "wifi", openudid: randomBytes(8).toString("hex"), clientudid: randomUUID(), cdid, region: "CN",
    tz_name: "Asia/Shanghai", tz_offset: 28800, sim_region: "cn", device_platform: "android", not_request_sender: 0,
    is_system_app: 0, sdk_flavor: "china", rom: "OS2.0", rom_version: "BP2A.250605.031.A3",
    ...(cfg.registerHeader || {}),
  };
  const q = new URLSearchParams(Object.entries({
    aid: "8662", app_name: "novelread", version_code: "73532", version_name: "7.3.5.32", manifest_version_code: "73532",
    update_version_code: "73532", channel: "update_64", device_platform: "android", os: "android", ssmix: "a",
    device_type: "25053RT47C", device_brand: "Redmi", language: "zh", os_api: "36", os_version: "16",
    resolution: "1280*2772", dpi: "520", ac: "wifi", req_id: randomUUID(), _rticket: String(Date.now()),
    ...(cfg.registerQuery || {}),
  }).sort(([a], [b]) => (a < b ? -1 : 1)));
  const { status, text } = await fetchText(`${cfg.registerUrl}?${q}`, {
    method: "POST", headers: { "User-Agent": cfg.registerUserAgent, Accept: "application/json", "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ magic_tag: "ss_app_log", header, _gen_time: Date.now() }),
  });
  if (status !== 200) throw new Error(`註冊 HTTP ${status}`);
  const r = JSON.parse(text);
  const device = String(r.device_id_str || r.device_id || ""), install = String(r.install_id_str || r.install_id || "");
  if (!/^\d+$/.test(device) || device === "0" || !/^\d+$/.test(install)) throw new Error("註冊沒有拿到裝置 ID");
  const dev = { device, install, cdid, egdi: String(r.klink_egdi || r.data?.klink_egdi || "").trim() };
  const act = new URLSearchParams({ aid: "8662", app_name: "novelread", channel: "update_64", device_id: device, iid: install,
    device_platform: "android", os: "android", version_code: "73932", version_name: "7.3.9.32", _rticket: String(Date.now()) });
  await fetchText(`${cfg.activateUrl}?${act}`, { headers: { "User-Agent": "com.phoenix.read/72232 (Linux; U; Android 16; zh_CN; 25053RT47C; Build/BP2A.250605.031.A3)" } }, 3000).catch(() => {});
  return dev;
}

function payload({ status, text }) {
  if (status !== 200) throw new Error(`HTTP ${status}`);
  if (!text) throw new Error("空白回應");
  const root = JSON.parse(text);
  if (root.code !== 0) throw new Error(`錯誤代碼 ${root.code}`);
  if (!root.data) throw new Error("沒有 data");
  return root.data;
}
async function appPost(host, path, dev, bodyObj) {
  const body = JSON.stringify(bodyObj);
  const s = sign(`https://${host}${path}`, dev, body);
  const headers = { ...s.headers, "User-Agent": cfg.playerUserAgent, Accept: "application/json", "Content-Type": "application/json; charset=utf-8" };
  return payload(await fetchText(s.url, { method: "POST", headers, body }, 18000));
}
async function videoTab(host, dev, vid) {
  const extra = { video_id: vid, video_id_type: "0", device_level: "1", need_all_video_definition: "1", need_mp4_align: "0",
    use_os_player: "0", video_platform: "1024", source: "0", from_video_id: "", ...(cfg.videoTabExtra || {}) };
  const s = sign(`https://${host}${cfg.videoTabPath}`, dev, null, extra);
  const data = payload(await fetchText(s.url, { headers: { ...s.headers, "User-Agent": cfg.videoTabUserAgent, Accept: "application/json" } }, 18000));
  const r = (data.video_model_data || data)[vid];
  if (!r || !Object.keys(r).length) throw new Error("video_tab 沒有這一集");
  return r;
}
async function multiVideo(host, dev, vid) {
  const data = await appPost(host, cfg.multiVideoPath, dev, {
    biz_param: { detail_page_version: 0, device_level: 1, disable_digg_stat: false, disable_video_relate_book: false,
      need_all_video_definition: true, need_mp4_align: false, use_os_player: false, use_server_dns: false, video_platform: 1024 },
    mixed_video_id_map: { 1004: [vid] }, dr_scene: "player",
  });
  const r = (data["1004"] || data)[vid];
  if (!r || !Object.keys(r).length) throw new Error("multi_video_model 沒有這一集");
  return r;
}
function bestUrl(result) {
  let model = result.video_model;
  if (typeof model === "string" && model) {
    const d = Buffer.from(model, "base64").toString();
    model = JSON.parse(d.trimStart().startsWith("{") ? d : model);
  }
  if ((!model || !Object.keys(model).length) && result.video_list) model = result;
  const list = Array.isArray(model?.video_list) ? model.video_list : Object.values(model?.video_list || {});
  for (const v of list) {
    let url = v.main_url || "";
    if (url && !url.startsWith("http")) url = Buffer.from(url, "base64").toString();
    if (url.startsWith("http")) return { url: url.replace(/^http:/, "https:"), encrypted: !!(v.encrypt_info?.spade_a) };
  }
  throw new Error("播放資料裡沒有影片網址");
}

// ── 依序檢測 ──
const steps = [];
async function step(name, fn) {
  const t = Date.now();
  try { const [value, detail] = await fn(); steps.push(`✓ ${name}（${Date.now() - t} ms）${detail}`); return value; }
  catch (e) { steps.push(`✗ ${name}（${Date.now() - t} ms）${e.message}`); throw e; }
}
async function rotate(fn) {
  let last;
  for (const host of cfg.playerHosts) { try { return [await fn(host), host]; } catch (e) { last = new Error(`${host}: ${e.message}`); } }
  throw last;
}
try {
  const catalog = await step("劇場目錄", async () => {
    const d = await page("/category/real-drama?page=1", "category_");
    const rows = (d.recommendList || []).map((r) => r.video_data || r).filter((r) => /^\d+$/.test(String(r.series_id_str || r.series_id)));
    if (!rows.length) throw new Error("目錄是空的");
    return [rows, `${rows.length} 部`];
  });
  const drama = catalog[0], seriesId = String(drama.series_id_str || drama.series_id);
  await step("劇集詳情", async () => {
    const d = await page(`/detail?series_id=${seriesId}`, "detail_");
    if (!d.seriesDetail) throw new Error("沒有 seriesDetail");
    return [d, `《${d.seriesDetail.series_name || d.seriesDetail.series_title || seriesId}》`];
  });
  const dev = await step("裝置註冊", async () => { const d = await register(); return [d, d.egdi ? "（含 klink_egdi）" : "（沒有 klink_egdi）"]; });
  const episodes = await step("分集清單", async () => {
    const [data, host] = await rotate((host) => appPost(host, cfg.episodeListPath, dev, {
      series_id: seriesId, biz_param: { caller_scene: "single_col", detail_page_version: 0, from_video_id: "",
        need_all_video_definition: false, need_mp4_align: false, source: 4, video_id_type: 1 } }));
    const list = data.video_data?.video_list || [];
    if (!list.length) throw new Error("沒有分集");
    return [list, `${list.length} 集（${host}）`];
  });
  const vid = String(episodes[0].vid);
  const media = await step("播放地址", async () => {
    let route = "video_tab", result;
    try { [result] = await rotate((h) => videoTab(h, dev, vid)); }
    catch (e) { route = "multi_video_model（video_tab 失敗：" + e.message + "）"; [result] = await rotate((h) => multiVideo(h, dev, vid)); }
    const m = bestUrl(result);
    return [m, `${route}${m.encrypted ? "，加密影片" : ""}`];
  });
  await step("下載影片", async () => {
    const res = await fetch(media.url, { headers: { Referer: cfg.mediaReferer, Range: "bytes=0-65535" }, signal: AbortSignal.timeout(20000) });
    const buf = Buffer.from(await res.arrayBuffer());
    if (![200, 206].includes(res.status) || buf.length < 1024) throw new Error(`HTTP ${res.status}，${buf.length} bytes`);
    return [null, `HTTP ${res.status}，開頭 ${buf.length} bytes`];
  });
  console.log(steps.join("\n") + "\n接口正常");
  process.exit(0);
} catch {
  console.log(steps.join("\n") + "\n接口失效");
  process.exit(1);
}
