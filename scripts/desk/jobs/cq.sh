#!/bin/bash
# Codex 单线队列(仓库版,2026-12-07;原 scratchpad/cq2.sh 的「job」一路):一行一项,`job <名>` = 跑 scripts/desk/jobs/<名>.sh <并发>。
#   bash scripts/desk/jobs/cq.sh [队列底本]        默认 scripts/desk/jobs/queue-2026-12-10.todo
# 底本只读:第一次起时拷成运行副本 scripts/.desk-jobs/queue.todo,逐行取用(主会话可随时往副本里添 / 调次序);「END」收工。
# 并发取 scripts/.desk-jobs/cq.conc(没有就 2,下一项生效)。失败(限流)→ 等 90 秒、探通了再试,至多 40 次;
# 守卫停了(scripts/.cache/codex-guard-stopped)即收工。日志 scripts/.desk-jobs/cq.log(由起它的命令重定向)。
cd /Users/gavin/work/hexagram
J=scripts/desk/jobs
W=scripts/.desk-jobs
Q=$W/queue.todo
mkdir -p $W/codex-ping $W/logs
[ -f "$Q" ] || cp "${1:-$J/queue-2026-12-10.todo}" "$Q"
stopped() { [ -f scripts/.cache/codex-guard-stopped ]; }
alive() { codex exec --skip-git-repo-check -C "$W/codex-ping" -s read-only "只回答两个字:在的" </dev/null 2>&1 | grep -q 'tokens used'; }
waitup() { until alive || stopped; do sleep 90; done; }
try() { local tag="$1" log="$2"; shift 2
  for n in $(seq 1 40); do
    stopped && return 9
    "$@" >> "$log" 2>&1; rc=$?
    sum=$(tail -8 "$log" | grep -E '成功' | tail -1 | cut -c1-90)
    if [ $rc = 0 ]; then echo "$(date '+%m-%d %H:%M') ✓ $tag(第 $n 次)· $sum · quota $(bash scripts/desk/codex-quota.sh)"; return 0; fi
    echo "$(date '+%m-%d %H:%M') … $tag 第 $n 次未成(exit $rc)· $sum"
    [ $rc = 1 ] && [ $n -ge 2 ] && { echo "$(date '+%m-%d %H:%M') ✓ $tag 有零星失败,先过(见 $W/<名>/fail/)· quota $(bash scripts/desk/codex-quota.sh)"; return 0; }
    [ $rc = 1 ] && continue
    sleep 90; waitup
  done
  echo "$(date '+%m-%d %H:%M') ✗ $tag 四十次未全成,放下"
}
echo "$(date '+%m-%d %H:%M') 队列上岗 · 余 $(grep -cv '^\s*$' $Q) 行 · quota $(bash scripts/desk/codex-quota.sh)"
waitup
while :; do
  stopped && { echo "$(date '+%m-%d %H:%M') 守卫已停,收工"; exit 0; }
  line=$(grep -v '^\s*#' $Q | grep -v '^\s*$' | head -1)
  if [ -z "$line" ]; then sleep 60; continue; fi
  [ "$line" = END ] && { echo "$(date '+%m-%d %H:%M') 收工 · quota $(bash scripts/desk/codex-quota.sh)"; exit 0; }
  # 删掉取走的这一行(只删第一处完全相同的行)
  awk -v L="$line" 'done || $0 != L { print; next } { done = 1 }' $Q > $Q.tmp && mv $Q.tmp $Q
  set -- $line; k=$1; b=$2; C=$(cat $W/cq.conc 2>/dev/null || echo 2)
  case $k in
    job) if [ -f $J/$b.sh ]; then try "$b" $W/logs/$b.log bash $J/$b.sh $C; else echo "没有 $J/$b.sh,跳过"; fi ;;
    *) echo "不认识的行:$line" ;;
  esac
done
