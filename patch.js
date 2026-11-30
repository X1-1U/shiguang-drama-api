// SPDX-License-Identifier: AGPL-3.0-only
// 拾光短劇「接口包」的一部分：hongguo-module.js（上游 guoapp-modules/hongguo，GPL-3.0，未修改）
// 載入後再執行這個檔案。這裡放會跟著紅果改版的東西：
//   1. __shiguangConfig：主機、路徑、User-Agent、註冊身份（App 端讀這份設定發請求）
//   2. 覆寫上游的 playbackQuery / playbackV5Medusa（2026-11-23 起的裝置可信度要求）
//   3. __shiguangSign：App 呼叫的簽名入口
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

playbackV5Medusa = function (queryHash, f13, ts, who, nowMs) {
  if (playbackV5Process === null) {
    playbackV5Process = {
      nonce: host.base64Encode(host.randomBytes(18)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
      started: nowMs
    };
  }
  const token = "A" + (playbackV5Process.nonce + "AAAAAAAAAAAAAAAAAAAAAAAA").slice(0, 24);
  const started = playbackV5Process.started;
  const flags = host.hexDecode("4480000000000000");
  const did = who.device_id, type = who.device_type, brand = who.device_brand || "HONOR";
  const deviceInfo = __pb([
    [1, 1], [2, 2], [3, "8662"], [4, did], [5, token], [6, "!noperm!"],
    [7, -888888], [8, -888888], [9, 3], [10, -888888], [11, "!notset!"], [12, "Asia/Shanghai,8"], [13, "zh_CN"],
    [14, 4], [16, 0, "f"], [17, 0, "f"], [18, 0, "f"], [19, 0, "f"], [20, 0, "f"], [21, 0, "f"],
    [22, who.os_version], [23, 41], [24, 36], [25, started], [26, started], [27, started], [28, nowMs],
    [29, -1], [30, type], [31, brand], [32, type], [33, type], [34, brand], [35, brand], [36, brand], [38, 31]
  ]);
  const env = __pb([
    [1, 100 + Math.floor(Math.random() * 21)], [2, 247235599], [3, 247235596], [5, 7],
    [6, "v04.10.03.04-bugfix"], [7, 10001 + Math.floor(Math.random() * 2000)], [8, who.channel],
    [12, deviceInfo], [13, __pb([[1, ts], [2, -2], [4, 200]])], [14, who.version_name]
  ]);
  const message = __pb([
    [1, playbackV5Magic], [2, 5], [3, u32le(host.randomBytes(4), 0)], [4, "8662"],
    [5, did], [6, "646637794"], [7, who.version_name], [8, "v04.10.03-ml-android"],
    [9, 0x040a0300], [10, flags], [12, ts], [13, f13], [14, sliceBytes(queryHash, 0, 6)],
    [15, __pb([[1, 305], [2, 4], [3, 694367], [5, 1621072674]])], [16, token], [17, ts], [20, "none"],
    [21, 312], [23, env],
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

function __shiguangSign(base, deviceId, installId, cdid, egdi, body, extra, nowMs) {
  __shiguangCdid = cdid; __shiguangEgdi = egdi;
  const query = Object.assign(playbackQuery(deviceId, installId), extra || {});
  const bytes = body === null ? new Uint8Array(0) : host.utf8Encode(body);
  const signed = signPlaybackV5(base, query, bytes, nowMs);
  return JSON.stringify({ url: signed.url, headers: signed.headers });
}