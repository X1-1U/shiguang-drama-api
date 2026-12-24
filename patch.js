// SPDX-License-Identifier: AGPL-3.0-only
// 拾光短劇「接口包」的一部分：hongguo-module.js（上游 guoapp-modules/hongguo，GPL-3.0，未修改）
// 載入後再執行這個檔案。這裡放會跟著紅果改版的東西：
//   1. __shiguangConfig：主機、路徑、User-Agent、註冊身份（App 端讀這份設定發請求）
//   2. 覆寫上游的 playbackQuery / playbackV5Medusa（2026-11-23 起的裝置可信度要求；2026-12-17 medusa 改精簡形態；2026-12-24 改回完整裝置畫像）
//   3. __shiguangSign：App 呼叫的簽名入口（2026-12-18 起分集清單、video_tab 改走 551 版 Argus/Ladon）
// 接口包可以遠端熱更新（見 ApiPack.kt），改這裡不必重裝 APK。

var __shiguangConfig = {
  // 播放／分集接口輪流問的主機，好的排前面。
  playerHosts: [
    "api5-normal-sinfonlineb.fqnovel.com", "api5-normal-sinfonlinea.fqnovel.com",
    "api5-normal-sinfonlinec.fqnovel.com", "api5-normal-lq.fqnovel.com", "api5-normal-hl.fqnovel.com"
  ],
  multiVideoPath: "/novel/player/multi_video_model/player/v1",
  videoTabPath: "/reading/bookapi/video_tab/multi_video_model/v1/",
  episodeListPath: "/novel/player/video_detail/v1/",
  playerUserAgent: "com.phoenix.read/73932 (Linux; U; Android 12; zh_CN_#Hans; PGT-AN10; Build/V417IR;tt-ok/3.12.13.20)",
  videoTabUserAgent: "com.phoenix.read/73932 (Linux; U; Android 16; zh_CN; 25053RT47C; Build/BP2A.250605.031.A3; Cronet/TTNetVersion:04657795 2026-01-23 QuicVersion:c67e9834 2025-09-08)",
  registerUserAgent: "com.phoenix.read/73532 (Linux; U; Android 16; zh_CN; 25053RT47C; Build/BP2A.250605.031.A3; Cronet/TTNetVersion:04657795 2026-01-23 QuicVersion:c67e9834 2025-09-08)",
  registerUrl: "https://log.snssdk.com/service/2/device_register/",
  activateUrl: "https://log5-applog-lf.fqnovel.com/service/2/app_alert_check/",
  mediaReferer: "https://novel.snssdk.com/",
  webBase: "https://hongguoduanju.com",
  // 可選：覆蓋裝置註冊的 header 欄位、註冊網址參數、video_tab 查詢參數（App 內建值之上再蓋一層）。
  registerHeader: {},
  registerQuery: {},
  videoTabExtra: {}
};

function __pbVarint(out, n) { while (n > 127) { out.push((n % 128) | 128); n = Math.floor(n / 128); } out.push(n); }
function __pb(fields) {
  const out = [];
  for (const field of fields) {
    const tag = field[0], value = field[1], type = field[2];
    if (type === "f") {
      __pbVarint(out, tag * 8 + 5);
      const raw = new Uint8Array(new Float32Array([value]).buffer);
      out.push(raw[0], raw[1], raw[2], raw[3]);
    } else if (typeof value === "number") {
      __pbVarint(out, tag * 8);
      __pbVarint(out, value < 0 ? -value * 2 - 1 : value * 2);
    } else {
      const bytes = typeof value === "string" ? host.utf8Encode(value) : value;
      if (bytes.length !== 0) {
        __pbVarint(out, tag * 8 + 2);
        __pbVarint(out, bytes.length);
        for (let i = 0; i < bytes.length; i++) out.push(bytes[i]);
      }
    }
  }
  return new Uint8Array(out);
}

var __shiguangCdid = "";
var __shiguangEgdi = "";
var __shiguangField21 = 369;

playbackQuery = function (deviceId, installId) {
  const values = {
    device_platform: "android", os: "android", ssmix: "a", cdid: __shiguangCdid || uuidLike(), channel: "vivo_8662_64",
    aid: "8662", app_name: "novelread", version_code: "74332", version_name: "7.4.3.32",
    manifest_version_code: "74332", update_version_code: "74332", resolution: "1920*1080", dpi: "280",
    device_type: "PGT-AN10", device_brand: "HONOR", language: "zh", os_api: "31", os_version: "12",
    ac: "wifi", host_abi: "arm64-v8a", dragon_device_type: "phone", pv_player: "74332",
    compliance_status: "0", need_personal_recommend: "1", player_so_load: "1", is_android_pad_screen: "0",
    rom_version: "V417IR+release-keys", iid: installId, device_id: deviceId
  };
  if (__shiguangEgdi) values.klink_egdi = __shiguangEgdi;
  return values;
};

// 2026-12-17：紅果收緊 medusa 檢查，改照 jackotom/hongguo-drama v9.9.2 的精簡形態。
// 2026-12-24：紅果又要完整裝置畫像，精簡版的 multi_video_model 一律 200＋空白。照 jackotom/hongguo-drama
// 10.2.8（9c878f8「修复 App 取源空响应签名」）src/native/playback-v5.js 的 medusa（GPL-3.0-only；
// 其上游為 N3urda/hongguoTV 69f219e/b993185）：裝置 token = "A"+nonce 同時放裝置欄位 5 與訊息欄位 16、
// 補回裝置／環境欄位（含 float 零值）、field15 計數改 305/4/694367/1621072674、field21 一律 369、旗標仍是 8 個零位元組。
playbackV5Medusa = function (queryHash, f13, ts, who, nowMs) {
  if (playbackV5Process === null) {
    playbackV5Process = {
      nonce: host.base64Encode(host.randomBytes(18)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
      started: nowMs
    };
  }
  const token = "A" + playbackV5Process.nonce;
  const started = playbackV5Process.started;
  const flags = new Uint8Array(8);
  const did = who.device_id, type = who.device_type, brand = who.device_brand || "HONOR";
  const envLaunch = Math.floor(Math.random() * 21) + 100;
  const envPid = Math.floor(Math.random() * 2000) + 10001;
  const deviceInfo = __pb([
    [1, 1], [2, 2], [3, "8662"], [4, did], [5, token], [6, "!noperm!"], [7, -888888], [8, -888888], [9, 3],
    [10, -888888], [11, "!notset!"], [12, "Asia/Shanghai,8"], [13, "zh_CN"], [14, 4],
    [16, 0, "f"], [17, 0, "f"], [18, 0, "f"], [19, 0, "f"], [20, 0, "f"], [21, 0, "f"],
    [22, who.os_version], [23, 41], [24, 36], [25, started], [26, started], [27, started], [28, nowMs], [29, -1],
    [30, type], [31, brand], [32, type], [33, type], [34, brand], [35, brand], [36, brand], [38, 31]
  ]);
  const env = __pb([
    [1, envLaunch], [2, 247235599], [3, 247235596], [5, 7], [6, "v04.10.03.04-bugfix"], [7, envPid],
    [8, who.channel], [12, deviceInfo], [13, __pb([[1, ts], [2, -2], [4, 200]])], [14, who.version_name]
  ]);
  const message = __pb([
    [1, playbackV5Magic], [2, 5], [3, u32le(host.randomBytes(4), 0)], [4, "8662"],
    [5, did], [6, "646637794"], [7, who.version_name], [8, "v04.10.03-ml-android"],
    [9, 0x040a0300], [10, flags], [12, ts], [13, f13], [14, sliceBytes(queryHash, 0, 6)],
    [15, __pb([[1, 305], [2, 4], [3, 694367], [5, 1621072674]])], [16, token], [17, ts], [20, "none"],
    [21, __shiguangField21], [23, env],
    [24, '{"cmr":16777216,"cmr2":16777216,"un_h":11,"vpn":0,"kd":0,"dyn":"","do":1,"tk":true}']
  ]);
  const nonce = u32le(host.randomBytes(4), 0);
  const hash = sm3(concatBytes(playbackV5SignKey, playbackV5Le32(nonce), playbackV5SignKey));
  const high = (nonce >>> 16) & 255;
  const seed = playbackV5Le32(~(((high << 11) | (nonce >>> 24)) ^ (high >>> 5) ^ high));
  const transformed = concatBytes(flags, playbackV5Xmxor(message, hash)).reverse();
  for (let index = 0; index < transformed.length; index++) transformed[index] ^= seed[(~index) & 3];
  const check = 0x18000001 | ((queryHash[0] & 63) << 14) | ((f13[0] & 63) << 8);
  const packed = concatBytes([0xca], host.randomBytes(4), playbackV5Le32(check), transformed,
                             [(nonce >>> 16) & 255, (nonce >>> 24) & 255]);
  const encrypted = playbackV5Carrier(host.md5(sliceBytes(playbackV5SignKey, 0, 16)),
                                      host.md5(sliceBytes(playbackV5SignKey, 16, 32)), packed, ts);
  const prefix = concatBytes(playbackV5Le32(5), playbackV5Magic);
  const stamp = playbackV5Le32(ts);
  for (let index = 0; index < prefix.length; index++) prefix[index] ^= stamp[index & 3];
  return host.base64Encode(concatBytes(prefix, [nonce & 255, (nonce >>> 8) & 255, 0, 1], encrypted));
};

// 2026-12-18：紅果把分集清單 /novel/player/video_detail/v1/ 和 video_tab 改成只收「551」版 X-Argus/X-Ladon，
// 帶 V5（Helios/Medusa）一律回 200＋空白（上游模組自帶的 3ccc 版 Argus 在 video_tab 也是空白）。
// 照 jackotom/hongguo-drama 10.0（f4cd9b3）src/native/app-source.js 改用 auth 'player'，簽名移植自同版
// src/native/playback-signature.js（GPL-3.0-only；其上游為 N3urda/hongguoTV、ch6vip/fqapp，同為 GPL-3.0-only）。
// 實測 App 送的未壓縮 JSON 正文、現有 playbackQuery、App 的 User-Agent 都能過。
// App 沒有 host.aesCbcEncrypt，這裡用純 JS 的 AES-128-CBC。
var __shiguangPlayerSignedPaths = ["/novel/player/video_detail/v1/", "/reading/bookapi/video_tab/multi_video_model/v1/"];

var __aesSbox = null, __aesKeyCache = null;
function __aesTables() {
  if (__aesSbox !== null) return __aesSbox;
  const sbox = new Uint8Array(256);
  let p = 1, q = 1;
  do {
    p = p ^ ((p << 1) & 255) ^ (p & 128 ? 0x1b : 0);
    q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 255; if (q & 128) q ^= 0x09;
    const x = q ^ ((q << 1) | (q >>> 7)) ^ ((q << 2) | (q >>> 6)) ^ ((q << 3) | (q >>> 5)) ^ ((q << 4) | (q >>> 4));
    sbox[p] = (x ^ 0x63) & 255;
  } while (p !== 1);
  sbox[0] = 0x63;
  __aesSbox = sbox;
  return sbox;
}
function __aesExpand(key) {
  const sbox = __aesTables();
  const w = new Uint8Array(176);
  for (let i = 0; i < 16; i++) w[i] = key[i];
  let rcon = 1;
  for (let i = 16; i < 176; i += 4) {
    let t0 = w[i - 4], t1 = w[i - 3], t2 = w[i - 2], t3 = w[i - 1];
    if (i % 16 === 0) {
      const s = t0;
      t0 = sbox[t1] ^ rcon; t1 = sbox[t2]; t2 = sbox[t3]; t3 = sbox[s];
      rcon = ((rcon << 1) ^ (rcon & 128 ? 0x1b : 0)) & 255;
    }
    w[i] = w[i - 16] ^ t0; w[i + 1] = w[i - 15] ^ t1; w[i + 2] = w[i - 14] ^ t2; w[i + 3] = w[i - 13] ^ t3;
  }
  return w;
}
function __aesXtime(b) { return ((b << 1) ^ (b & 128 ? 0x1b : 0)) & 255; }
function __aesBlock(w, s) {
  const sbox = __aesTables();
  for (let i = 0; i < 16; i++) s[i] ^= w[i];
  for (let round = 1; round <= 10; round++) {
    const t = new Uint8Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) t[c * 4 + r] = sbox[s[((c + r) % 4) * 4 + r]];
    if (round < 10) {
      for (let c = 0; c < 4; c++) {
        const a0 = t[c * 4], a1 = t[c * 4 + 1], a2 = t[c * 4 + 2], a3 = t[c * 4 + 3], all = a0 ^ a1 ^ a2 ^ a3;
        t[c * 4] ^= all ^ __aesXtime(a0 ^ a1); t[c * 4 + 1] ^= all ^ __aesXtime(a1 ^ a2);
        t[c * 4 + 2] ^= all ^ __aesXtime(a2 ^ a3); t[c * 4 + 3] ^= all ^ __aesXtime(a3 ^ a0);
      }
    }
    for (let i = 0; i < 16; i++) s[i] = t[i] ^ w[round * 16 + i];
  }
}
// AES-128-CBC，不另外補位（呼叫端已用 pad16 對齊 16 位元組）。
function __aesCbcEncrypt(key, iv, data) {
  if (__aesKeyCache === null || __aesKeyCache.key !== host.hexEncode(key)) {
    __aesKeyCache = { key: host.hexEncode(key), w: __aesExpand(key) };
  }
  const w = __aesKeyCache.w;
  const out = new Uint8Array(data.length);
  const block = new Uint8Array(16);
  for (let i = 0; i < 16; i++) block[i] = iv[i];
  for (let offset = 0; offset < data.length; offset += 16) {
    for (let i = 0; i < 16; i++) block[i] ^= data[offset + i];
    __aesBlock(w, block);
    for (let i = 0; i < 16; i++) out[offset + i] = block[i];
  }
  return out;
}

var __argus551Rounds = null;
function __argus551Simon(data) {
  if (__argus551Rounds === null) {
    const key = host.hexDecode("fc78e0a9657a0c748ce51559903ccf03510e51d3cff232d71343e88a321c5304");
    const rounds = [];
    for (let index = 0; index < 4; index++) rounds.push(readU64(key, index * 8));
    for (let index = 4; index < 72; index++) {
      let mixed = rotl64(rounds[index - 1], -3) ^ rounds[index - 3];
      mixed ^= rotl64(mixed, -1);
      rounds.push((~rounds[index - 4] & mask64) ^ mixed ^ ((0x3dc94c3a046d678bn >> BigInt((index - 4) % 62)) & 1n) ^ 3n);
    }
    __argus551Rounds = rounds;
  }
  for (let offset = 0; offset < data.length; offset += 16) {
    let left = readU64(data, offset);
    let right = readU64(data, offset + 8);
    for (const round of __argus551Rounds) {
      const next = left ^ (rotl64(right, 1) & rotl64(right, 8)) ^ rotl64(right, 2) ^ round;
      left = right;
      right = next;
    }
    writeU64(data, offset, left);
    writeU64(data, offset + 8, right);
  }
  return data;
}

function __argus551(rawQuery, bodyMd5, stamp, aid, deviceId, versionName) {
  const counters = [];
  varintField(counters, 1, 1); varintField(counters, 2, 1); varintField(counters, 3, 1); varintField(counters, 7, 0xc792eccc);
  const environment = [];
  bytesField(environment, 1, host.utf8Encode("NX551J")); varintField(environment, 2, 8196); varintField(environment, 4, 0x80e0d800);
  const message = [];
  varintField(message, 1, 1077940818);
  varintField(message, 2, 2);
  varintField(message, 3, u32le(host.randomBytes(4), 0));
  bytesField(message, 4, host.utf8Encode(aid));
  bytesField(message, 5, host.utf8Encode(deviceId));
  bytesField(message, 6, host.utf8Encode("1611921764"));
  bytesField(message, 7, host.utf8Encode(versionName));
  bytesField(message, 8, host.utf8Encode("v04.04.05-ov-android"));
  varintField(message, 9, 134744640);
  bytesField(message, 10, new Uint8Array(8));
  varintField(message, 11, 0);
  varintField(message, 12, stamp * 2);
  bytesField(message, 13, sliceBytes(sm3(bodyMd5 === null ? new Uint8Array(16) : bodyMd5), 0, 6));
  bytesField(message, 14, sliceBytes(sm3(rawQuery === "" ? new Uint8Array(16) : host.utf8Encode(rawQuery)), 0, 6));
  bytesField(message, 15, counters);
  bytesField(message, 16, []);
  bytesField(message, 20, host.utf8Encode("none"));
  varintField(message, 21, 738);
  bytesField(message, 23, environment);
  varintField(message, 25, 2);
  const magic = [0xf2, 0xf7, 0xfc, 0xff, 0xf2, 0xf7, 0xfc, 0xff];
  const framed = concatBytes(magic, __argus551Simon(pad16(new Uint8Array(message))), host.hexDecode("eafb2cfe8568519154"));
  for (let index = 8; index < framed.length; index++) framed[index] ^= magic[index % 8];
  framed.reverse();
  const container = pad16(concatBytes(framed, host.utf8Encode("ao")));
  return host.base64Encode(concatBytes([0xf2, 0x81], __aesCbcEncrypt(host.hexDecode("d31e3718288a1027baab59f146a09a9c"),
                                                                   host.hexDecode("ea180a0336ed352fcd24e4d50018ae54"), container)));
}

function __shiguangPlayerSign(rawQuery, body, aid, deviceId, versionName, nowMs) {
  const stamp = Math.floor(nowMs / 1000) >>> 0;
  const bodyMd5 = body === null || body.length === 0 ? null : host.md5(body);
  const headers = {
    "X-Khronos": String(stamp),
    "X-SS-Req-Ticket": String(stamp * 1000),
    "X-Argus": __argus551(rawQuery, bodyMd5, stamp, aid, deviceId, versionName),
    "X-Ladon": ladon(aid, stamp, host.randomBytes(4), aid)
  };
  if (bodyMd5 !== null) {
    headers["X-SS-STUB"] = host.hexEncode(bodyMd5).toUpperCase();
    headers["Content-Type"] = "application/json; charset=utf-8";
  }
  return headers;
}

function __shiguangUsesPlayerSign(base) {
  const path = String(base).replace(/^https?:\/\/[^\/]+/, "").split("?")[0];
  return __shiguangPlayerSignedPaths.indexOf(path) >= 0;
}

function __shiguangSign(base, deviceId, installId, cdid, egdi, body, extra, nowMs) {
  __shiguangCdid = cdid; __shiguangEgdi = egdi;
  const query = Object.assign(playbackQuery(deviceId, installId), extra || {});
  if (__shiguangUsesPlayerSign(base)) {
    query._rticket = String(nowMs);
    const rawQuery = encodeQuery(query);
    const headers = __shiguangPlayerSign(rawQuery, body === null ? null : host.utf8Encode(body), query.aid,
                                         query.device_id, query.version_name, nowMs);
    return JSON.stringify({ url: base + "?" + rawQuery, headers });
  }
  const bytes = body === null ? new Uint8Array(0) : host.utf8Encode(body);
  const signed = signPlaybackV5(base, query, bytes, nowMs);
  return JSON.stringify({ url: signed.url, headers: signed.headers });
}