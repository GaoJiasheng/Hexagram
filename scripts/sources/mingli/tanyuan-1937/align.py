"""命理探原换底本(2026-12-14):节本(旧 83 篇)与 1937 订正本(新)逐字对齐。

    python3 align.py <old.json> <new.json> <out.json>

old.json / new.json 是 src/data/mingli/classics/tanyuan.json 的旧版(git HEAD,节本)与新版(管线新产出,圈点本)。
做法:两边各取「字」(去标点、去空白;与 scripts/lib/punct-layer.mjs 的 core 同一套标点集),比对时再折叠几组
只是字形不同的字(尅=克、煞=杀、枝=支、於=于、幹=干……),先按 6 字片段投票找出旧篇落在新本哪几篇,再在那几篇里
用 difflib 逐字对齐。输出每个旧段每个「字」对到新本的 (章, 段, 字位),对不上的记 null。
后续各层(断句、译文、锚注、详注、白话引文、读法 / 组包坐标)都从这张字表派生,见 migrate.mjs。
"""
import json, re, sys, difflib
from collections import Counter, defaultdict

PUNCT = re.compile(r'[\s　，。；：！？、「」『』《》〈〉（）()“”‘’·—…,.;:!?"\'\-]')
FOLD = str.maketrans({'尅': '克', '剋': '克', '煞': '杀', '殺': '杀', '枝': '支', '於': '于', '幹': '干', '着': '著',
                      '衝': '冲', '沖': '冲', '曰': '云', '己': '已', '巳': '已', '強': '强'})


def core_with_idx(s):
    out, idx = [], []
    for i, ch in enumerate(s):
        if PUNCT.match(ch):
            continue
        out.append(ch)
        idx.append(i)
    return ''.join(out), idx


def fold(s):
    return s.translate(FOLD)


def main(old_p, new_p, out_p):
    old = json.load(open(old_p))
    new = json.load(open(new_p))
    # 新本:全书字流,每字记 (章号, 段号, 段内字位)
    nstream, nloc = [], []
    nch_span = {}
    for c in new['chapters']:
        a = len(nstream)
        for pi, p in enumerate(c['paragraphs']):
            core, _ = core_with_idx(p['original'])
            for k, ch in enumerate(core):
                nstream.append(ch)
                nloc.append((c['no'], pi, k))
        nch_span[c['no']] = (a, len(nstream))
    nfold = fold(''.join(nstream))
    K = 6
    grams = defaultdict(list)
    for i in range(len(nfold) - K + 1):
        grams[nfold[i:i + K]].append(i)

    def ch_of(i):
        return nloc[i][0]

    result = {'old': [], 'chapters': []}
    for c in old['chapters']:
        ocore_paras = []
        for pi, p in enumerate(c['paragraphs']):
            core, _ = core_with_idx(p['original'])
            ocore_paras.append(core)
        ofull = ''.join(ocore_paras)
        of = fold(ofull)
        votes = Counter()
        for i in range(len(of) - K + 1):
            hits = grams.get(of[i:i + K], [])
            if 0 < len(hits) <= 3:
                for h in hits:
                    votes[ch_of(h)] += 1
        total = max(1, len(of) - K + 1)
        cands = sorted([n for n, v in votes.items() if v >= max(3, 0.04 * total)])
        # 候选篇取连续区间(中间夹着的篇一并算进来,对齐时自然落空)
        if cands:
            lo, hi = cands[0], cands[-1]
            if hi - lo > 6:   # 太散:只取票数最多的那一篇前后
                top = votes.most_common(1)[0][0]
                lo = hi = top
                for n in sorted(cands):
                    if abs(n - top) <= 2:
                        lo, hi = min(lo, n), max(hi, n)
            a, b = nch_span[lo][0], nch_span[hi][1]
        else:
            a = b = 0
        seg = nfold[a:b]
        sm = difflib.SequenceMatcher(None, of, seg, autojunk=False)
        cmap = [None] * len(of)
        for op, i1, i2, j1, j2 in sm.get_opcodes():
            if op == 'equal':
                for k in range(i2 - i1):
                    cmap[i1 + k] = ('=', a + j1 + k)
            elif op == 'replace' and (i2 - i1) == (j2 - j1):
                for k in range(i2 - i1):
                    cmap[i1 + k] = ('~', a + j1 + k)
        # 拆回旧段
        pos = 0
        for pi, core in enumerate(ocore_paras):
            m = []
            for k in range(len(core)):
                v = cmap[pos + k]
                if v is None:
                    m.append(None)
                else:
                    nc, npi, nk = nloc[v[1]]
                    m.append([nc, npi, nk, v[0]])
            result['old'].append({'ch': c['no'], 'p': pi, 'core': core, 'map': m})
            pos += len(core)
        matched = sum(1 for v in cmap if v)
        result['chapters'].append({'ch': c['no'], 'title': c['title'], 'new': list(range(lo, hi + 1)) if cands else [],
                                   'chars': len(of), 'matched': matched, 'ratio': round(matched / max(1, len(of)), 3)})
    json.dump(result, open(out_p, 'w'), ensure_ascii=False)
    for r in result['chapters']:
        flag = '' if r['ratio'] >= 0.9 else '  <<<'
        print(r['ch'], r['title'], '→', r['new'], r['chars'], r['ratio'], flag)


if __name__ == '__main__':
    main(*sys.argv[1:4])
