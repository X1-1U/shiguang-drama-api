#!/bin/bash
# ImmortalWrt 路由器上的每日接口維護（cron 每 3 小時跑一次）。
#   1. 拉最新倉庫 → 跑 check.mjs → 看上游有沒有新提交
#   2. 接口正常、上游沒有可疑改動：只更新 status.json（每天最多一次）
#   3. 接口失效，或上游改了簽名／播放相關的東西：叫 Claude Code 照 CLAUDE.md 修，修好就發佈
#   4. 結果寫進 status.json 推上去，手機 App「接口」頁會顯示
# 需要：/root/duanju/deploy_key（倉庫部署金鑰，可推送）、/root/duanju/token（claude setup-token 產生的權杖）
set -u
D=/root/duanju
R=$D/shiguang-drama-api
LOG=$D/run.log
export HOME=/root
export GIT_SSH_COMMAND="dbclient -i $D/deploy_key -y"
[ -f "$D/token" ] && export CLAUDE_CODE_OAUTH_TOKEN="$(cat "$D/token")"

# 同時只跑一份
mkdir "$D/.lock" 2>/dev/null || { echo "$(date '+%F %T') 上一輪還在跑，跳過" >> "$LOG"; exit 0; }
trap 'rmdir "$D/.lock"' EXIT
exec >> "$LOG" 2>&1
echo "===== $(date '+%F %T') ====="

cd "$R" || exit 1
# 拉用 https（公開倉庫不用金鑰），推用 SSH 部署金鑰
git remote set-url origin https://github.com/X1-1U/shiguang-drama-api.git
PUSH=git@github.com:X1-1U/shiguang-drama-api.git
git config user.name "ImmortalWrt 接口維護"
git config user.email "duanju-router@users.noreply.github.com"
git fetch -q origin && git reset -q --hard origin/main || { echo "拉不到倉庫"; exit 1; }

check=$(node tools/check.mjs 2>&1); ok=$?
echo "$check"
news=$(node tools/upstream.mjs 2>/dev/null || echo "[]")
# 上游提交標題有這些字才算可疑（UI、文件之類的改動不叫 Claude）
suspicious=$(echo "$news" | grep -ciE '"title": ".*(签名|簽名|sign|播放|play|video_model|multi_video|video_tab|注册|註冊|device|设备|設備|medusa|helios|argus|ladon|接口|api|鉴权|鑒權|解密|decrypt|红果.*(修复|失效)|修复.*红果)')

net_down=0
echo "$check" | grep -q "✗ 劇場目錄.*fetch failed" && net_down=1

result=""; message=""
if [ $ok -eq 0 ] && [ "$suspicious" -eq 0 ]; then
  result="ok"; message="接口正常"
  node tools/upstream.mjs --update
elif [ $net_down -eq 1 ]; then
  result="network"; message="路由器暫時連不到紅果，下次再試"
else
  if [ -z "${CLAUDE_CODE_OAUTH_TOKEN:-}" ]; then
    result="broken"; message="接口失效，但路由器還沒設定 Claude 權杖，沒辦法自動修"
  else
    echo "--- 叫 Claude 處理（檢測 $([ $ok -eq 0 ] && echo 通過 || echo 失敗)，可疑上游提交 $suspicious 筆）"
    # 先把 Claude Code 更新到最新版（舊版可能不支援指定的模型）
    npm install -g @anthropic-ai/claude-code@latest --loglevel=error >/dev/null 2>&1
    before=$(git rev-parse HEAD)
    prompt="你在 ImmortalWrt 路由器上維護「拾光短劇」的紅果接口包（這個倉庫）。照 CLAUDE.md 的每日接口維護流程做完一輪。
這一輪 tools/check.mjs 的結果（exit $ok）：
$check

上游的新提交：
$news

注意：這台路由器在台灣家用網路，連得到紅果；跑 check 不需要代理設定。不能用推播通知。
修好且 check 通過後：node tools/publish.mjs "<給手機使用者看的一句繁體中文說明>"，然後 node tools/upstream.mjs --update，git add -A、commit（繁體中文訊息）、git push git@github.com:X1-1U/shiguang-drama-api.git HEAD:main（GIT_SSH_COMMAND 已設好部署金鑰）。
修不好或需要改 App 的 Kotlin：什麼都不要發佈，只在最後一行輸出「需要更新 APK：<原因>」或「修不好：<原因>」。
只是上游有改動但接口沒壞、也不需要跟：node tools/upstream.mjs --update 後 commit 並 push。"
    timeout 1800 claude -p "$prompt" --model claude-opus-5-5 \
      --allowedTools "Bash,Read,Edit,Write,Glob,Grep,WebFetch" --max-turns 80 > "$D/claude-last.txt" 2>&1
    tail -20 "$D/claude-last.txt"
    git fetch -q origin && git reset -q --hard origin/main
    recheck=$(node tools/check.mjs 2>&1); reok=$?
    version=$(node -e 'console.log(require("./api.json").version)')
    if [ $reok -eq 0 ]; then
      if [ "$(git rev-parse HEAD)" != "$before" ] && git log --format=%s "$before..HEAD" | grep -qv "上游\|status"; then
        result="fixed"; message="已自動修好，接口 v$version"
      else
        result="ok"; message="接口正常（已看過上游改動）"
      fi
    else
      result="broken"
      message=$(grep -E "^(需要更新 APK|修不好)：" "$D/claude-last.txt" | tail -1)
      [ -z "$message" ] && message="接口失效，自動修復沒成功：$(echo "$recheck" | grep '✗' | head -1)"
    fi
  fi
fi

# status.json：結果有變，或今天還沒寫過，才推
now=$(date '+%Y-%m-%d %H:%M')
old=$(node -e 'try{const s=require("./status.json");console.log(s.result+"|"+s.message+"|"+String(s.checked).slice(0,10))}catch{console.log("")}')
if [ "$old" != "$result|$message|${now:0:10}" ]; then
  node -e '
    const fs=require("fs");
    fs.writeFileSync("status.json", JSON.stringify({checked: process.argv[1], result: process.argv[2], message: process.argv[3],
      version: require("./api.json").version}, null, 2)+"\n");' "$now" "$result" "$message"
  git add -A && git commit -qm "維護狀態：$message" && { git push -q "$PUSH" HEAD:main && echo "已推送狀態"; } || echo "推送失敗（部署金鑰還沒加？）"
fi
echo "結果：$result $message"
# 日誌只留最後 2000 行
tail -n 2000 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"
