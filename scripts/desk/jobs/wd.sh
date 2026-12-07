#!/bin/bash
# 看门狗(仓库版,2026-12-07;做法同 12-03 的 scratchpad/wd.sh):
#   · 额度守卫不在 → 重起(codex-quota.sh --guard 90;没有守卫就没有 90% 这条线)
#   · 队列不在而运行副本还有活 → 重起队列(各 job 都跳过已有产物,可反复跑)
#   · 队列跑到头而额度未到线 → 把底本里的 job 行补扫一轮;补扫一轮没有任何新产物 → 收工
#   · 守卫到线(codex-guard-stopped)→ 收工
#   nohup bash scripts/desk/jobs/wd.sh >> scripts/.desk-jobs/cq.log 2>&1 &
# 注意:本脚本与起它的命令行里不要出现别的队列脚本名(pgrep -f 会命中自己,互等过一次)。
cd /Users/gavin/work/hexagram
J=scripts/desk/jobs
W=scripts/.desk-jobs
L=$W/cq.log
BASE="${1:-$J/queue-2026-12-10.todo}"
mkdir -p $W
say() { echo "$(date '+%m-%d %H:%M') [看门狗] $*" >> $L; }
stopped() { [ -f scripts/.cache/codex-guard-stopped ]; }
queue_up() { pgrep -f 'desk/jobs/cq[.]sh' >/dev/null; }
guard_up() { pgrep -f 'codex-quota[.]sh --guard' >/dev/null; }
left() { grep -v '^\s*#' $W/queue.todo 2>/dev/null | grep -v '^\s*$' | grep -vx END | wc -l | tr -d ' '; }
caffeinate -i -w $$ &
say "上岗 · quota $(bash scripts/desk/codex-quota.sh)"
MARK=$W/wd.mark; rm -f $MARK
while :; do
  stopped && { say "守卫到线,收工 · quota $(bash scripts/desk/codex-quota.sh)"; exit 0; }
  guard_up || { say "守卫不在,重起"; nohup bash scripts/desk/codex-quota.sh --guard 90 >> $W/guard.log 2>&1 & }
  if ! queue_up; then
    sleep 20; queue_up && continue; stopped && continue
    if [ "$(left)" -gt 0 ]; then
      say "队列不在了(副本还剩 $(left) 行),接着跑"
    else
      if [ -f $MARK ] && [ -z "$(find $W -path '*/out/*' -name '*.json' -newer $MARK 2>/dev/null | head -1)" ]; then
        say "补扫一轮没有新产出,全部跑完,收工 · quota $(bash scripts/desk/codex-quota.sh)"; exit 0
      fi
      touch $MARK; { grep '^job ' "$BASE"; echo END; } > $W/queue.todo
      say "队列跑到头而额度未到线,补扫一轮($(left) 项,已有的跳过)"
    fi
    nohup bash $J/cq.sh "$BASE" >> $L 2>&1 &
    sleep 30
  fi
  sleep 60
done
