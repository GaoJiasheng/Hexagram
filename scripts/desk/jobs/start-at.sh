#!/bin/bash
# 到点(默认 2026-12-10 16:05 本机时间,Codex 周额度约 15:46 重置之后)自动起 Codex 队列:
# 删上次到线的停止标记 → 并发 2 → 起看门狗 wd.sh(它会起 90% 守卫与队列 cq.sh)。
#   nohup bash scripts/desk/jobs/start-at.sh [YYYYmmddHHMM] >> scripts/.desk-jobs/cq.log 2>&1 &
cd "$(dirname "$0")/../../.."
AT="${1:-202612101605}"
echo "$(date '+%m-%d %H:%M') start-at 等到 $AT 起队列"
while [ "$(date +%Y%m%d%H%M)" -lt "$AT" ]; do sleep 300; done
rm -f scripts/.cache/codex-guard-stopped
mkdir -p scripts/.desk-jobs && echo 2 > scripts/.desk-jobs/cq.conc
echo "$(date '+%m-%d %H:%M') start-at 到点,起看门狗"
exec bash scripts/desk/jobs/wd.sh
