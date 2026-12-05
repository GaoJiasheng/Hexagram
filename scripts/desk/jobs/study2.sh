#!/bin/bash
# 读法数据 · 第二轮(D 寓言史事 / A 经传叠层 / F 诗词曲 / G 条文与表 / I 古文 / H 命理;规格 docs/desk-reading-spec.md §8)。
# 一本一本 shape → data → book → apply,**只进暂存** scripts/.desk-study/_staged/,绝不写 scripts/authored/。已有暂存成品的跳过。
# 退出码:0 全成 · 1 有零星失败 · 3 限流或额度到线(队列 cq2.sh 的 try 会等一会儿再来)。
#   bash scripts/desk/jobs/study2.sh [并发]          # 并发只作用于 data 步(默认 3)
# 队列里加一行即开跑:  echo 'job study2' >> <scratchpad>/cq2.todo
# 这一份是仓库里的底本(scratchpad 会被清);队列要的是 <scratchpad>/jobs/study2.sh,开跑前拷一份过去:
#   cp scripts/desk/jobs/study2.sh <scratchpad>/jobs/study2.sh
#
# 次序:小而形状清楚的在前(参同契、宋词补遗、悟真篇),最贵的古文观止压在最后;命理九本只跑 shape(逐章全是机算),很快。
# 估算(node scripts/desk/study-codex.mjs --estimate <书…>):合计约 462 万 token ≈ 7–9 个周额度点。
cd /Users/gavin/work/hexagram
C="${1:-3}"
BOOKS="cantongqi songci-buyi wuzhenpian
yuanqu songci300 tangshi300
zhanguoce liezi
bencaojing jinkui shanghanlun
zhenquan luoluzi lixuzhong yuzhao wuxingdayi qiongtong yuanhai ditiansui sanming
kewen guwenguanzhi"
done=0; left=0
for b in $BOOKS; do
  [ -f scripts/.desk-study/_staged/$b.json ] && { done=$((done+1)); continue; }
  [ -f scripts/.cache/codex-guard-stopped ] && exit 0
  echo "=== $b $(date '+%m-%d %H:%M')"
  node scripts/desk/study-codex.mjs $b shape 2>&1 | tail -3; rc=${PIPESTATUS[0]}; [ $rc = 3 ] && exit 3
  [ -f scripts/.desk-study/$b/shape.json ] || { echo "  $b shape 没出来,先跳过"; left=$((left+1)); continue; }
  node scripts/desk/study-codex.mjs $b data --concurrency $C 2>&1 | tail -3; rc=${PIPESTATUS[0]}; [ $rc = 3 ] && exit 3
  node scripts/desk/study-codex.mjs $b book 2>&1 | tail -2; rc=${PIPESTATUS[0]}; [ $rc = 3 ] && exit 3
  node scripts/desk/study-apply.mjs $b 2>&1 | tail -4
  if [ -f scripts/.desk-study/_staged/$b.json ]; then done=$((done+1)); echo "  ✓ $b 入暂存 · quota $(bash scripts/desk/codex-quota.sh)"; else left=$((left+1)); echo "  ✗ $b 没过闸或缺单元"; fi
done
echo "成功 $done · 失败 $left"
[ $left = 0 ] && exit 0 || exit 1
