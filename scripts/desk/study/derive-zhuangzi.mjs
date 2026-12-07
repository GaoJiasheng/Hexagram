#!/usr/bin/env node
// 《庄子》读法包的派生部分(docs/desk-reading-spec.md §1、§3.6)。
//
// 输入:书桌内容包 public/desk/v1/zhuangzi.<hash>.json(坐标)· 站内寓言索引 src/data/dao/zhuangzi-fables.json
//       · 人写的草稿 scripts/authored/desk-study/drafts/zhuangzi.json(层、层卡 / 母题卡 / 人物卡、故事卡的 brief 与 body、
//         outline.nodes、paths、recite「名句」)。
// 产出:就地改写草稿里派生的那几块——
//   marks          故事起止(open / close: "story:<id>",起点那一段另带 label / card)
//   cards.s-<id>   故事卡的 name / kicker / chengyu(取自站内,chengyu 另补落点 at);brief / body 保留人写的
//   sets           母题(motif:*,按下面 MOTIFS 表)+ 人物(person:*,按 PERSONS 表扫全书)
//   outline.fables 八十九则清单(第二张目录「寓言」)
//   recite[1]      「成语出处」一组(站内 chengyu.from 的落点)
// 最后自查全部落点、键引用、字数;有错退 1。
//
//   node scripts/desk/study/derive-zhuangzi.mjs            派生 + 写回 + 自查
//   node scripts/desk/study/derive-zhuangzi.mjs --check    只自查,不写

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { widenNotes } from './fullwidth.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const DRAFT = path.join(ROOT, 'scripts/authored/desk-study/drafts/zhuangzi.json');
const FABLES = path.join(ROOT, 'src/data/dao/zhuangzi-fables.json');
const CHECK_ONLY = process.argv.includes('--check');

function findPack() {
  const dir = path.join(ROOT, 'public/desk/v1');
  const hits = fs.readdirSync(dir).filter((f) => /^zhuangzi\.[0-9a-f]+\.json$/.test(f));
  if (hits.length !== 1) throw new Error(`书桌包 zhuangzi.<hash>.json 应恰有一份,找到 ${hits.length}`);
  return path.join(dir, hits[0]);
}
const pack = JSON.parse(fs.readFileSync(findPack(), 'utf8'));
const chap = new Map(pack.chapters.map((c) => [c.no, c]));
const segText = (ch, seg) => chap.get(ch)?.segs?.[seg]?.o;

// 站内 slug 的篇序 → 书桌章号
const OFFSET = { 'zhuangzi-neipian': 0, 'zhuangzi-waipian': 7, 'zhuangzi-zapian': 22 };
const PART = { 'zhuangzi-neipian': '内篇', 'zhuangzi-waipian': '外篇', 'zhuangzi-zapian': '杂篇' };

// —— 起点前移:站内 kw 落在对话中段(或故事的引子在前一两段),起点挪到引子那一段 ——
// id: 起点 seg(书桌坐标)。不在表里的,起点 = kw 所在段。
const START_FRAME = {
  kanjing: 26,    // 公孙龙问于魏牟 —— 井蛙是魏牟的答语
  yangniao: 17,   // 颜渊东之齐,孔子有忧色 —— 养鸟是孔子答子贡语中的比方
  chugou: 14,     // 孔子西游于衞,颜渊问师金
  chenji: 40,     // 孔子谓老聃曰:丘治六经
  yidai: 14,      // 孔子围于陈蔡之间,大公任往吊之
  linhui: 19,     // 孔子问子桑雽
  rufu: 32,       // 庄子见鲁哀公
  baiju: 17,      // 孔子问于老聃曰:敢问至道
  muma: 15,       // 黄帝将见大隗乎具茨之山
  wojiao: 16,     // 惠子闻之而见戴晋人(更前 10–15 是魏莹与犀首、季子、华子争伐齐,作引子不并入)
  tanli: 27,      // 人有见宋王者,锡车十乘,以其十乘骄穉庄子
  yufu: 0,        // 《渔父》通篇一则:孔子游乎缁帷之林
};

// —— 止点:故事讲完、转入议论或下一则之前的那一段(书桌 seg)。一则一行。——
const STOP = {
  // 内篇 · 逍遥游
  kunpeng: 0, tiaojiu: 2, xuyou: 3, guyeshe: 4, dahu: 5, dashu: 6,
  // 齐物论
  sanlai: 0, zhaosan: 3, wangni: 8, liji: 9, wangliang: 10, hudie: 11,
  // 养生主
  paoding: 1, zezhi: 2, qinshi: 3,
  // 人间世
  xinzhai: 0, tanglang: 2, lishe: 3, zhilishu: 5, fengxi: 6,
  // 德充符
  wangtai: 0, shentujia: 1, aitaituo: 3, wuqing: 5,
  // 大宗师(xiangru、cangzhou 同在第 2 段)
  xiangru: 2, cangzhou: 2, simoni: 5, fangwai: 6, zuowang: 9,
  // 应帝王
  tiangen: 2, jixian: 4, hundun: 5,
  // 外篇
  fujing: 1,                           // 骈拇
  bole: 0,                             // 马蹄
  daoyou: 2, qiegou: 3,                // 胠箧
  guangcheng: 3,                       // 在宥
  xuanzhu: 3, huafeng: 5, baoweng: 11, // 天地(汉阴丈人连子贡回去转述孔子一段)
  lunbian: 38,                         // 天道
  chugou: 19, xiaopin: 20, chenji: 43, // 天运(师金一段话拆两则:刍狗至桔槔柤梨 / 西施)
  hebo: 15, kanjing: 27, handan: 29, yewei: 33, yuanchu: 35, haoliang: 41, // 秋水
  gupen: 7, kulou: 16, yangniao: 19,   // 至乐
  chengtiao: 9, muji: 31, lvliang: 36, ziqing: 38, // 达生
  caibucai: 3, yidai: 18, linhui: 21, yique: 37, nilv: 39, // 山木
  bubu: 20, rufu: 37, zhenhua: 39,     // 田子方
  zhibeiyou: 8, baiju: 22, dongguo: 34, // 知北游
  // 杂篇
  nanrong: 23,                         // 庚桑楚
  muma: 22, yunjin: 32,                // 徐无鬼
  wojiao: 28, lumang: 35,              // 则阳
  fuyu: 2, fazhong: 5, shengui: 20, wangquan: 28, // 外物
  zhengxi: 18,                         // 寓言
  yuanxian: 26, zengzi: 27,            // 让王
  daozhi: 15, weisheng: 24,            // 盗跖(盗跖语中段起尾生一则,接到孔子出门「几不免虎口」)
  shuojian: 28,                        // 说剑(通篇)
  yufu: 27,                            // 渔父(通篇)
  tulong: 14, shizhi: 18, tanli: 28, houzang: 32, // 列御寇
  wuche: 22,                           // 天下
};

// —— 母题:set 键 → 名称、说明卡、故事 id(按书序)、另加的非故事落点 ——
const MOTIFS = [
  { key: 'motif:ji', name: '技进乎道', card: 'm-ji',
    stories: ['paoding', 'baoweng', 'lunbian', 'chengtiao', 'lvliang', 'ziqing', 'zhenhua', 'yunjin', 'tulong'],
    extra: [{ ch: 19, k: '津人操舟若神', note: '津人操舟：善游者忘水' }] },
  { key: 'motif:wuyong', name: '无用之用', card: 'm-wuyong',
    stories: ['dahu', 'dashu', 'lishe', 'zhilishu', 'fengxi', 'caibucai'],
    extra: [{ ch: 4, k: '南伯子綦游乎商之丘', note: '商丘大木：不材之木' }, { ch: 26, k: '子言无用', note: '惠子说庄子之言无用' }] },
  { key: 'motif:menghua', name: '梦与化', card: 'm-menghua',
    stories: ['kunpeng', 'liji', 'hudie', 'lishe', 'simoni', 'kulou', 'shengui'] },
  { key: 'motif:sisheng', name: '死生', card: 'm-sisheng',
    stories: ['liji', 'qinshi', 'cangzhou', 'simoni', 'fangwai', 'zhibeiyou', 'baiju', 'gupen', 'kulou', 'houzang'] },
  { key: 'motif:xiaoda', name: '小大之辨', card: 'm-xiaoda',
    stories: ['kunpeng', 'tiaojiu', 'hebo', 'kanjing', 'wojiao'] },
  { key: 'motif:yanyi', name: '言与意', card: 'm-yanyi',
    stories: ['xuanzhu', 'lunbian', 'chenji', 'zhibeiyou', 'dongguo', 'wangquan'] },
  { key: 'motif:huibian', name: '与惠子辩', card: 'm-huibian',
    stories: ['dahu', 'dashu', 'wuqing', 'yuanchu', 'haoliang', 'gupen', 'yunjin', 'wuche'],
    extra: [{ ch: 26, k: '子言无用', note: '子言无用：立足之地' }] },
  { key: 'motif:xing', name: '任性 · 伤于人为', card: 'm-xing',
    stories: ['hundun', 'fujing', 'bole', 'xiaopin', 'handan', 'yangniao'] },
  { key: 'motif:ci', name: '辞聘 · 不为所用', card: 'm-ci',
    stories: ['xuyou', 'yewei', 'yuanchu', 'yuanxian', 'zengzi', 'shizhi', 'tanli'],
    extra: [{ ch: 32, k: '子见夫牺牛乎', note: '牺牛之喻' }] },
  { key: 'motif:xin', name: '丧我 · 心斋 · 坐忘', card: 'm-xin',
    stories: ['sanlai', 'xinzhai', 'wangtai', 'zuowang', 'jixian', 'nanrong'] },
];

// —— 人物:扫全书,凡某段原文含其称名即入汇读;k 取段内最先出现的称名 ——
const PERSONS = [
  { key: 'person:kongzi', name: '孔子', card: 'p-kongzi', names: ['孔子', '仲尼', '孔丘'] },
  { key: 'person:huizi', name: '惠子', card: 'p-huizi', names: ['惠子', '惠施'] },
  { key: 'person:laodan', name: '老聃', card: 'p-laodan', names: ['老聃', '老耼', '老子'] },
  { key: 'person:yanhui', name: '颜回', card: 'p-yanhui', names: ['颜回', '颜渊'] },
  { key: 'person:liezi', name: '列子', card: 'p-liezi', names: ['子列子', '列子', '列御寇'] },
  { key: 'person:zhuangzhou', name: '庄周', card: 'p-zhuangzhou', names: ['庄子', '庄周'] },
  { key: 'person:zigong', name: '子贡', card: 'p-zigong', names: ['子贡'] },
];

const errors = [];
const warns = [];
const err = (m) => errors.push(m);

// ———————————————————————————— 派生 ————————————————————————————
const draft = JSON.parse(fs.readFileSync(DRAFT, 'utf8'));
const fables = JSON.parse(fs.readFileSync(FABLES, 'utf8')).fables;

function locateIn(ch, from, to, k) {
  for (let s = from; s <= to; s++) if (segText(ch, s)?.includes(k)) return s;
  return -1;
}

const stories = fables.map((f) => {
  const ch = f.ch + OFFSET[f.slug];
  const c = chap.get(ch);
  if (!c) { err(`${f.id}: 书桌无第 ${ch} 章`); return null; }
  if (c.title !== f.pian) err(`${f.id}: 篇名不合(站内 ${f.pian} / 书桌 ${c.title})`);
  let kwSeg = segText(ch, f.para)?.includes(f.kw) ? f.para : locateIn(ch, 0, c.segs.length - 1, f.kw);
  if (kwSeg < 0) { err(`${f.id}: kw「${f.kw}」在第 ${ch} 章找不到`); return null; }
  if (kwSeg !== f.para) warns.push(`${f.id}: kw 在 seg ${kwSeg},站内 para ${f.para}`);
  const start = START_FRAME[f.id] ?? kwSeg;
  const end = STOP[f.id];
  if (end === undefined) err(`${f.id}: 止点表里没有`);
  if (start > kwSeg) err(`${f.id}: 起点 ${start} 在 kw 段 ${kwSeg} 之后`);
  if (end < kwSeg || end >= c.segs.length) err(`${f.id}: 止点 ${end} 不合(kw 段 ${kwSeg},共 ${c.segs.length} 段)`);
  return { ...f, ch, kwSeg, start, end, part: PART[f.slug] };
}).filter(Boolean);
for (const id of Object.keys(STOP)) if (!stories.find((s) => s.id === id)) err(`止点表多出 ${id}`);
const byId = new Map(stories.map((s) => [s.id, s]));

// marks
const marks = {};
const push = (ch, seg, key, val) => {
  const m = ((marks[ch] ??= {})[seg] ??= {});
  m[key] = m[key] === undefined ? val : [].concat(m[key], val);
};
for (const s of stories) {
  push(s.ch, s.start, 'open', `story:${s.id}`);
  push(s.ch, s.start, 'label', s.title);
  push(s.ch, s.start, 'card', `s-${s.id}`);
}
for (const s of stories) push(s.ch, s.end, 'close', `story:${s.id}`);
// 键按数字排
const sortObj = (o) => Object.fromEntries(Object.keys(o).sort((a, b) => a - b).map((k) => [k, o[k]]));
const marksSorted = sortObj(Object.fromEntries(Object.entries(marks).map(([ch, m]) => [ch, sortObj(m)])));

// 书桌里成语用字以原文为准(站内照通行写法「得鱼忘筌」,注「原文作『荃』」;书桌自测「出自哪一则」的则名是「得鱼忘荃」,
// 两处用字不一读者会以为是两回事——2026-12-07 第一轮复走)。只改书桌这份,站内不动。
const DESK_CHENGYU = {
  '得鱼忘筌': { text: '得鱼忘荃', note: '原文作「荃」，后世多写作「得鱼忘筌」' },
};

// 故事卡
const cards = draft.cards ?? {};
for (const s of stories) {
  const key = `s-${s.id}`;
  const old = cards[key] ?? {};
  const chengyu = (s.chengyu ?? []).map((c) => {
    let seg = locateIn(s.ch, s.start, s.end, c.from);
    if (seg < 0) seg = locateIn(s.ch, 0, chap.get(s.ch).segs.length - 1, c.from);
    if (seg < 0) err(`${s.id}: 成语「${c.text}」的出处「${c.from}」找不到`);
    const o = { text: c.text, from: c.from };
    if (c.later) o.later = true;
    if (c.note) o.note = c.note;
    Object.assign(o, DESK_CHENGYU[c.text] ?? {});
    o.at = { ch: s.ch, seg, k: c.from };
    return o;
  });
  const card = { name: s.title, layer: 'story', kicker: `${s.part} · ${s.pian}` };
  if (old.brief) card.brief = old.brief; else err(`${key}: 缺 brief`);
  if (old.body) card.body = old.body; else err(`${key}: 缺 body`);
  if (chengyu.length) card.chengyu = chengyu;
  card.see = MOTIFS.filter((m) => m.stories.includes(s.id)).map((m) => m.card);
  if (!card.see.length) delete card.see;
  cards[key] = card;
}
for (const k of Object.keys(cards)) if (k.startsWith('s-') && !byId.has(k.slice(2))) err(`多余的故事卡 ${k}`);

// sets
const storyAt = (s) => {
  const at = { ch: s.ch, seg: s.start };
  if (segText(s.ch, s.start).includes(s.kw)) at.k = s.kw;
  return at;
};
const sets = {};
for (const m of MOTIFS) {
  const items = m.stories.map((id) => {
    const s = byId.get(id);
    if (!s) { err(`${m.key}: 没有故事 ${id}`); return null; }
    return { at: storyAt(s), story: id, note: s.title };
  }).filter(Boolean);
  for (const x of m.extra ?? []) {
    const seg = locateIn(x.ch, 0, chap.get(x.ch).segs.length - 1, x.k);
    if (seg < 0) { err(`${m.key}: 第 ${x.ch} 章找不到「${x.k}」`); continue; }
    items.push({ at: { ch: x.ch, seg, k: x.k }, note: x.note });
  }
  items.sort((a, b) => a.at.ch - b.at.ch || a.at.seg - b.at.seg);
  sets[m.key] = { kind: 'motif', name: m.name, card: m.card, items };
}
const storyOf = (ch, seg) => stories.find((s) => s.ch === ch && s.start <= seg && seg <= s.end);
for (const p of PERSONS) {
  const items = [];
  for (const c of pack.chapters) {
    c.segs.forEach((sg, i) => {
      let best = null;
      for (const n of p.names) {
        const at = sg.o.indexOf(n);
        if (at >= 0 && (best === null || at < best.at)) best = { at, n };
      }
      if (!best) return;
      const st = storyOf(c.no, i);
      const it = { at: { ch: c.no, seg: i, k: best.n } };
      it.note = st ? `${c.title} · ${st.title}` : c.title;
      items.push(it);
    });
  }
  sets[p.key] = { kind: 'person', aliases: p.names.filter((n) => n !== p.name), name: p.name, card: p.card, items };
}

// outline.fables
const motifsOf = (id) => MOTIFS.filter((m) => m.stories.includes(id)).map((m) => m.key);
const fableList = stories.map((s) => ({
  id: s.id, title: s.title, part: s.part, pian: s.pian,
  at: { ch: s.ch, seg: s.start }, end: { ch: s.ch, seg: s.end },
  card: `s-${s.id}`, motifs: motifsOf(s.id),
}));

// recite「成语出处」
const chengyuRecite = { title: '成语出处', note: '说出这个成语出自哪一则', items: [] };
for (const s of stories) for (const c of cards[`s-${s.id}`].chengyu ?? []) {
  chengyuRecite.items.push({ ch: c.at.ch, seg: c.at.seg, k: c.from, note: `${c.text} · ${s.title}` });
}

// 组装(键序固定)
// 我方文字(站内寓言索引的成语 note 等)的半角标点归全角;k / from 是原文子串不动
const out = widenNotes({
  book: 'zhuangzi', v: 1,
  layers: draft.layers,
  marks: marksSorted,
  cards,
  outline: { ...draft.outline, fables: fableList },
  sets,
  paths: draft.paths,
  recite: [draft.recite.find((r) => r.title === '名句'), chengyuRecite].filter(Boolean),
});

// ———————————————————————————— 自查 ————————————————————————————
const LIM = { gist: 30, brief: 60, body: 160, note: 40, outlineNote: 30 };
function checkAt(where, at) {
  if (!at || typeof at.ch !== 'number') return err(`${where}: 落点缺 ch`);
  if (!chap.has(at.ch)) return err(`${where}: 无第 ${at.ch} 章`);
  if (at.seg === undefined) return;
  const t = segText(at.ch, at.seg);
  if (t === undefined) return err(`${where}: 第 ${at.ch} 章无 seg ${at.seg}`);
  if (at.k !== undefined && !t.includes(at.k)) err(`${where}: k「${at.k}」不是 ${at.ch}:${at.seg} 原文子串`);
}
const len = (s) => [...(s ?? '')].length;

// marks:章段存在,open/close 成对、不交叉(同一段可一起一止;同一段两则依次起止)
const stack = [];
const openSeen = new Set();
for (const [chS, m] of Object.entries(out.marks)) {
  const ch = +chS;
  for (const [segS, mk] of Object.entries(m)) {
    const seg = +segS;
    checkAt(`marks ${ch}:${seg}`, { ch, seg });
    const opens = [].concat(mk.open ?? []);
    const closes = [].concat(mk.close ?? []);
    for (const c of [].concat(mk.card ?? [])) if (!out.cards[c]) err(`marks ${ch}:${seg}: card ${c} 未定义`);
    if (mk.layer && !out.layers[mk.layer]) err(`marks ${ch}:${seg}: layer ${mk.layer} 未定义`);
    if ([].concat(mk.label ?? []).length !== opens.length) err(`marks ${ch}:${seg}: label 与 open 个数不合`);
    // 同一段内:先处理「本段起本段止」的,按 open 次序;再处理跨段的
    for (const o of opens) {
      if (openSeen.has(o)) err(`${o} 起了两次`);
      openSeen.add(o);
      if (stack.length) err(`${o} 在 ${stack.at(-1)} 未止时开始(嵌套或交叉)`);
      stack.push(o);
      if (closes.includes(o)) stack.pop();
    }
    for (const c of closes) {
      if (opens.includes(c)) continue;
      if (stack.at(-1) !== c) err(`marks ${ch}:${seg}: close ${c} 与未止的 ${stack.at(-1) ?? '(无)'} 不配`);
      else stack.pop();
    }
    if (stack.length) {
      // 跨章不许
      const nextCh = Object.keys(out.marks).map(Number).find((x) => x > ch);
      const lastSeg = Math.max(...Object.keys(m).map(Number));
      if (seg === lastSeg && nextCh !== undefined) err(`${stack.at(-1)} 跨章未止`);
    }
  }
}
if (stack.length) err(`未止:${stack.join(',')}`);
for (const s of stories) if (!openSeen.has(`story:${s.id}`)) err(`story:${s.id} 没有 open`);

// layers / cards
for (const [k, l] of Object.entries(out.layers)) {
  if (l.card && !out.cards[l.card]) err(`layer ${k}: card ${l.card} 未定义`);
  if (!['flush', 'flush-bold', 'indent', 'rule', 'quiet'].includes(l.style)) err(`layer ${k}: style ${l.style} 不在 v1 之列`);
}
const bookText = pack.chapters.map((c) => c.segs.map((s) => s.o).join('\n')).join('\n');
const offBookQuotes = [];
for (const [k, c] of Object.entries(out.cards)) {
  if (c.layer && !out.layers[c.layer]) err(`card ${k}: layer ${c.layer} 未定义`);
  if (len(c.brief) > LIM.brief) err(`card ${k}: brief ${len(c.brief)} 字 > ${LIM.brief}`);
  for (const [i, b] of (c.body ?? []).entries()) if (len(b) > LIM.body) err(`card ${k}: body[${i}] ${len(b)} 字 > ${LIM.body}`);
  for (const s of c.see ?? []) if (!out.cards[s]) err(`card ${k}: see ${s} 未定义`);
  if (c.eg) {
    if (c.eg.at) { checkAt(`card ${k}.eg`, c.eg.at); if (!segText(c.eg.at.ch, c.eg.at.seg)?.includes(c.eg.q)) err(`card ${k}: eg.q 不是落点原文子串`); }
    else offBookQuotes.push(`${k}.eg: ${c.eg.q}`);
  }
  for (const cy of c.chengyu ?? []) checkAt(`card ${k}.chengyu ${cy.text}`, cy.at);
  // 卡里「」引的字,凡不在本书原文里的,列出来给人核(多半是站外书、或是概念词)
  for (const t of [c.brief, ...(c.body ?? [])]) for (const m of (t ?? '').matchAll(/「([^「」]+)」/g)) {
    const q = m[1].replace(/[，。？！；：、]$/, '');
    if (!bookText.includes(q)) offBookQuotes.push(`${k}: 「${m[1]}」`);
  }
}

// outline
let expect = 1;
for (const n of out.outline.nodes) {
  if (n.from !== expect) err(`outline ${n.title}: from ${n.from} 不接 ${expect}`);
  if (n.card && !out.cards[n.card]) err(`outline ${n.title}: card 未定义`);
  if (n.layer && !out.layers[n.layer]) err(`outline ${n.title}: layer 未定义`);
  if (len(n.note) > LIM.outlineNote) err(`outline ${n.title}: note ${len(n.note)} 字 > ${LIM.outlineNote}`);
  let e2 = n.from;
  for (const c of n.children ?? []) {
    if (c.from !== e2 || c.to !== c.from) err(`outline ${c.title}: from/to 不连续`);
    if (chap.get(c.from)?.title !== c.title) err(`outline ${c.title}: 与第 ${c.from} 章篇名 ${chap.get(c.from)?.title} 不合`);
    if (len(c.note) > LIM.outlineNote) err(`outline ${c.title}: note ${len(c.note)} 字 > ${LIM.outlineNote}`);
    e2 = c.to + 1;
  }
  if (e2 !== n.to + 1) err(`outline ${n.title}: 子节点未覆盖到 ${n.to}`);
  expect = n.to + 1;
}
if (expect !== pack.chapters.length + 1) err(`outline 未覆盖全书(到 ${expect - 1})`);
for (const f of out.outline.fables) {
  checkAt(`fables ${f.id}`, f.at); checkAt(`fables ${f.id}.end`, f.end);
  for (const m of f.motifs) if (!out.sets[m]) err(`fables ${f.id}: motif ${m} 未定义`);
  if (!out.cards[f.card]) err(`fables ${f.id}: card 未定义`);
}
if (out.outline.fables.length !== 89) err(`fables ${out.outline.fables.length} 则,应 89`);

// sets
for (const [k, s] of Object.entries(out.sets)) {
  if (!s.items?.length) err(`set ${k}: 没有 items`);
  if (s.card && !out.cards[s.card]) err(`set ${k}: card ${s.card} 未定义`);
  for (const [i, it] of s.items.entries()) {
    checkAt(`set ${k}[${i}]`, it.at);
    if (len(it.note) > LIM.note) err(`set ${k}[${i}]: note ${len(it.note)} 字 > ${LIM.note}`);
    if (it.story && !byId.has(it.story)) err(`set ${k}[${i}]: story ${it.story} 未定义`);
  }
  if (s.kind === 'person') {
    const p = PERSONS.find((x) => x.key === k);
    for (const it of s.items) if (!p.names.some((n) => segText(it.at.ch, it.at.seg).includes(n))) err(`set ${k}: ${it.at.ch}:${it.at.seg} 不含其名`);
  }
}
// paths
for (const p of out.paths) {
  if (len(p.note) > LIM.note) err(`path ${p.key}: note 超长`);
  if (p.layer && !out.layers[p.layer]) err(`path ${p.key}: layer 未定义`);
  if (p.rule && !out.layers[p.rule]) err(`path ${p.key}: rule ${p.rule} 未定义`);
  for (const it of p.items ?? []) checkAt(`path ${p.key}`, it);
}
// recite
for (const r of out.recite) for (const [i, it] of r.items.entries()) {
  checkAt(`recite ${r.title}[${i}]`, it);
  if (len(it.note) > LIM.note) err(`recite ${r.title}[${i}]: note 超长`);
}
// layers note(spec 没给上限,按 body 160 看)
for (const [k, l] of Object.entries(out.layers)) if (len(l.note) > LIM.body) err(`layer ${k}: note 超长`);

// ———————————————————————————— 输出 ————————————————————————————
if (!CHECK_ONLY && !errors.length) fs.writeFileSync(DRAFT, JSON.stringify(out, null, 2) + '\n');

const nStory = stories.length;
const spans = stories.map((s) => s.end - s.start + 1);
console.log(`故事 ${nStory} 则(起点前移 ${Object.keys(START_FRAME).length} 则;单段 ${spans.filter((x) => x === 1).length} 则,最长 ${Math.max(...spans)} 段)`);
console.log(`卡 ${Object.keys(out.cards).length} 张 · set ${Object.keys(out.sets).length} 组(${Object.entries(out.sets).map(([k, s]) => `${k} ${s.items.length}`).join(',')})`);
console.log(`recite:${out.recite.map((r) => `${r.title} ${r.items.length}`).join(',')}`);
if (warns.length) console.log(`提示:\n  ${warns.join('\n  ')}`);
if (offBookQuotes.length) console.log(`卡里引号内不在本书原文的(站外书 / 概念词,供人核):\n  ${offBookQuotes.join('\n  ')}`);
if (errors.length) { console.error(`错误 ${errors.length}:\n  ${errors.join('\n  ')}`); process.exit(1); }
console.log(CHECK_ONLY ? '自查通过(未写回)' : `已写回 ${path.relative(ROOT, DRAFT)},自查通过`);
