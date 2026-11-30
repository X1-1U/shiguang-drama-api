#!/usr/bin/env python3
"""重算 hongguo-module.js / patch.js 的 SHA-256，把 api.json 版本加一並寫上說明。
用法：python3 tools/publish.py "<更新說明>"
（先跑 node tools/check.mjs 確認接口正常，再執行這支，最後 commit 並 push。）"""
import datetime, hashlib, json, pathlib, sys

root = pathlib.Path(__file__).resolve().parent.parent
note = sys.argv[1] if len(sys.argv) > 1 else ""
path = root / "api.json"
manifest = json.loads(path.read_text()) if path.exists() else {"version": 0}
manifest["version"] = int(manifest.get("version", 0)) + 1
manifest["date"] = datetime.date.today().isoformat()
manifest["note"] = note
manifest["files"] = {
    name: {"url": name, "sha256": hashlib.sha256((root / name).read_bytes()).hexdigest()}
    for name in ("hongguo-module.js", "patch.js")
}
manifest.setdefault("minAppVersion", 1)
manifest.setdefault("upstreams", ["OOIUa/hongguo-android", "jackotom/hongguo-drama", "Xanerix/guoapp@main:native/core"])
path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
print(f"api.json → v{manifest['version']}")
