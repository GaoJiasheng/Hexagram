#!/bin/bash
# 宋词三百首 20 首补小序(Codex 认序 + 写序的译文 / 锚注 / 详注,只进暂存 scripts/.desk-jobs/songci-xu/)。说明见 songci-xu.mjs 头注。
# 退出码:0 全成 · 1 零星失败 · 3 限流或额度到线(守卫已停 / 周额度 ≥ 90%)。   bash scripts/desk/jobs/songci-xu.sh [并发]    (试跑:LIMIT=3 bash … 只跑前 3 个待跑单元)
cd /Users/gavin/work/hexagram
C="${1:-2}"
[ -d scripts/.desk-jobs/songci-xu/in ] || node scripts/desk/jobs/songci-xu.mjs prep || exit 1
node scripts/desk/jobs/songci-xu.mjs run --concurrency "$C" ${LIMIT:+--limit $LIMIT}
