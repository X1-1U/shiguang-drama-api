# 每日接口維護（給定時自動任務）

目標：讓「拾光短劇」App 的紅果短劇接口保持能用。手機端只能熱更新這個倉庫裡的
`hongguo-module.js` 與 `patch.js`；其餘流程寫死在 App 的 Kotlin 裡，`tools/check.mjs` 是它的忠實翻版。

## 每次執行

1. `node tools/check.mjs`（雲端環境有 HTTPS_PROXY 時要加 `NODE_USE_ENV_PROXY=1`，有 /root/.ccr/ca-bundle.crt 時再加 `NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt`）。
2. 讀三個上游的 commits.atom，跟 `upstream-seen.json` 比較，列出新提交：
   - https://github.com/OOIUa/hongguo-android/commits.atom （Kotlin，GPL-3.0，最常先修好）
   - https://github.com/jackotom/hongguo-drama/commits.atom （JS 桌面版，GPL-3.0，已宣布暫停維護）
   - https://github.com/Xanerix/guoapp/commits/main/native/core.atom （GPL-3.0，只看紅果相關：provider_hongguo_*、簽名、播放）
3. 分情況：
   - **檢測通過、上游沒有跟播放／簽名／裝置註冊／分集有關的改動** → 只更新 `upstream-seen.json`（有變才 commit），結束。
   - **檢測通過、但上游改了簽名或請求格式** → 讀那些提交的 diff。只有在確定紅果已經或即將強制新格式時才跟改；
     改完 check 仍要通過才發佈。拿不準就不動，只記下 seen。
   - **檢測失敗** → 看哪一步壞了，到上游最新提交找對應的修法，移植到 `patch.js`（必要時換掉 `hongguo-module.js`），
     反覆跑 `node tools/check.mjs` 直到通過。
4. 有改接口檔時：`python3 tools/publish.py "<一句中文說明，給手機上的使用者看>"`，然後 commit（繁體中文訊息）並 push 到 main。
   手機 App 下次啟動就會跳「短劇接口有更新」。
5. 修不好，或修法需要改 App 本身（Kotlin）：用推播通知（PushNotification）告訴使用者「需要更新 APK：<原因>」，
   並在最後的回報寫清楚壞在哪一步、上游怎麼修的、App 要改什麼。**不要**發佈沒通過檢測的接口包。
   （雲端的 GitHub 權限不能開 issue，別試。）

## patch.js 能改什麼

- `__shiguangConfig`：`playerHosts`、`multiVideoPath`、`videoTabPath`、`episodeListPath`、三個 User-Agent、
  `registerUrl`、`activateUrl`、`mediaReferer`、`webBase`，以及覆蓋用的 `registerHeader`、`registerQuery`、`videoTabExtra`。
- `playbackQuery`、`playbackV5Medusa`（覆寫上游模組的同名函式）、`__shiguangSign(base, deviceId, installId, cdid, egdi, body|null, extra, nowMs)`
  —— 回傳 `JSON.stringify({url, headers})`，App 和 check.mjs 都靠這個介面，簽名不能改。
- JS 跑在 Android 的 QuickJS 上（ES2020，沒有 Node API、沒有 fetch）；只能用 `host.md5/randomBytes/utf8Encode/utf8Decode/hexEncode/hexDecode/base64Encode/base64Decode`。

## 規矩

- 只讀上游、不往上游發 issue 或 PR。移植的程式碼要是 GPL-3.0 相容授權；沒有授權的倉庫只能看思路，不能抄程式碼。
- 不要讓 check.mjs 為了通過而變得跟 App 行為不一致；它必須代表手機上真的會發生的事。
- `api.json` 的 `version` 只增不減；每次發佈都經過 publish.py 重算 SHA-256。
