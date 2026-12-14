# 用法: python3 -I jbdiff.py <简体录文> —— 在节本 tanyuan.txt 里找对应段,逐处列出字差(去标点比)
import re, sys, difflib
J = open('/Users/gavin/work/hexagram/scripts/sources/mingli/tanyuan.txt').read()
def norm(s): return re.sub(r'[^㐀-鿿\U00020000-\U0003ffff□]', '', s)
A = norm(open(sys.argv[1]).read()); B = norm(J)
if len(A) < 10: print('录文过短'); sys.exit()
def find(seg):
    i = B.find(seg); return i
heads = [A[k:k+10] for k in range(0, min(len(A)-10, 200), 5)]
tails = [A[len(A)-10-k:len(A)-k] for k in range(0, min(len(A)-10, 200), 5)]
s = next((B.find(h) - k*5 for k, h in enumerate(heads) if B.find(h) >= 0), -1)
e = next((B.find(t) + 10 + k*5 for k, t in enumerate(tails) if B.find(t) >= 0), -1)
if s < 0 or e < 0 or e <= s:
    print('节本里找不到对应段(可能节本未收此页)'); sys.exit()
Bs = B[max(0, s-40):e+40]
sm = difflib.SequenceMatcher(None, A, Bs, autojunk=False)
m = sm.find_longest_match(0, len(A), 0, len(Bs))
sm = difflib.SequenceMatcher(None, A, B[max(0,s):e], autojunk=False)
print('录文字数', len(A), '节本段字数', e - s, '相似度', round(sm.ratio(), 3))
for op, i1, i2, j1, j2 in sm.get_opcodes():
    if op != 'equal':
        print(op, A[max(0,i1-8):i1] + '【录:' + A[i1:i2] + ' | 节:' + B[s+j1:s+j2] + '】' + A[i2:i2+8])
