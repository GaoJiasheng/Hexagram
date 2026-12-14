# 用法: python3 -I abdiff.py <录文A> <录文B> —— 两份独立录文逐字比(去标点),另列句读差
import re, sys, difflib
def body(p): return '\n'.join(l for l in open(p).read().split('\n') if not l.startswith('#'))
def norm(s): return re.sub(r'\[\?[^\]]*\]', '', re.sub(r'[^㐀-鿿\U00020000-\U0003ffff□〔〕\[\]?]', '', s))
a, b = body(sys.argv[1]), body(sys.argv[2])
A, B = norm(a), norm(b)
sm = difflib.SequenceMatcher(None, A, B, autojunk=False)
print('A', len(A), 'B', len(B), '相似度', round(sm.ratio(), 4))
for op, i1, i2, j1, j2 in sm.get_opcodes():
    if op != 'equal': print('字', op, A[max(0,i1-8):i1] + '【A:' + A[i1:i2] + ' | B:' + B[j1:j2] + '】' + A[i2:i2+8])
pa = re.sub(r'\[\?[^\]]*\]', '', a); pb = re.sub(r'\[\?[^\]]*\]', '', b)
pa = re.sub(r'[^㐀-鿿。、〔〕]', '', pa); pb = re.sub(r'[^㐀-鿿。、〔〕]', '', pb)
sp = difflib.SequenceMatcher(None, pa, pb, autojunk=False)
n = 0
for op, i1, i2, j1, j2 in sp.get_opcodes():
    if op != 'equal' and re.fullmatch(r'[。、〔〕]*', pa[i1:i2] + pb[j1:j2]):
        n += 1
        if n <= 60: print('读', pa[max(0,i1-6):i1] + '【A:' + pa[i1:i2] + ' | B:' + pb[j1:j2] + '】' + pa[i2:i2+6])
print('句读差', n)
