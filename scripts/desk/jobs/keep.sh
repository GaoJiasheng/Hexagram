#!/bin/bash
# 单件活守到跑完:bash scripts/desk/jobs/keep.sh <活名> <并发>(环境变量 CODEX_MODEL / CODEX_EFFORT / CODEX_QUOTA_LINE 照传)
# 限流(退出码 3)等 3 分钟再来;守卫到线就收工;全成或连续两轮只剩零星失败也收工。
cd /Users/gavin/work/hexagram
J=$1; C=${2:-8}; L=scripts/.desk-jobs/$J/run.log; ones=0
mkdir -p scripts/.desk-jobs/$J
say() { echo "$(date '+%m-%d %H:%M') [$J] $* · quota $(bash scripts/desk/codex-quota.sh)" >> $L; }
caffeinate -i -w $$ &
say 上岗
for n in $(seq 1 200); do
  [ -f scripts/.cache/codex-guard-stopped ] && { say 守卫到线,收工; exit 9; }
  node scripts/desk/jobs/$J.mjs run --concurrency $C >> $L 2>&1; rc=$?
  say "第 $n 轮退出码 $rc"
  [ $rc = 0 ] && exit 0
  if [ $rc = 1 ]; then ones=$((ones+1)); [ $ones -ge 2 ] && exit 1; else sleep 180; fi
done
