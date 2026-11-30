# 拾光短劇 · 接口包

給「拾光短劇」安卓 App 用的紅果接口包。App 每次啟動讀 `api.json`，版本比手機上的新就提示更新，
下載 `hongguo-module.js` 與 `patch.js` 並驗證 SHA-256 後換上，不必重裝 APK。

| 檔案 | 內容 |
| --- | --- |
| `api.json` | 版本、日期、說明、各檔 SHA-256、要監測的上游 |
| `hongguo-module.js` | 上游 guoapp-modules/hongguo 的 main.js（GPL-3.0，未修改） |
| `patch.js` | 主機／路徑／User-Agent 設定、裝置設定檔、簽名入口（AGPL-3.0） |
| `tools/check.mjs` | 電腦版健康檢測，跟 App 走同一套流程：`node tools/check.mjs` |
| `tools/publish.py` | 重算 SHA-256、版本加一：`python3 tools/publish.py "說明"` |
| `upstream-seen.json` | 自動任務已經看過的上游提交 |

每天有定時任務照 `CLAUDE.md` 檢查，接口失效就修好並發佈。
