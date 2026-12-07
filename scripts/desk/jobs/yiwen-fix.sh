#!/bin/bash
# 站内译文疑误(白话复核 b1–b5 报出、本轮未改的 1028 条):Codex 逐条对原文核、出改法提案,只进暂存 scripts/.desk-jobs/yiwen-fix/。说明见 yiwen-fix.mjs 头注。
# 退出码:0 全成 · 1 零星失败 · 3 限流或额度到线。   bash scripts/desk/jobs/yiwen-fix.sh [并发]    (试跑:LIMIT=3 bash … 只跑前 3 个待跑单元)
cd /Users/gavin/work/hexagram
C="${1:-3}"
[ -d scripts/.desk-jobs/yiwen-fix/in ] || node scripts/desk/jobs/yiwen-fix.mjs prep || exit 1
node scripts/desk/jobs/yiwen-fix.mjs run --concurrency "$C" ${LIMIT:+--limit $LIMIT}
