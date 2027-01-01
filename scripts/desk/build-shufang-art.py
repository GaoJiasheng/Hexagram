#!/usr/bin/env python3
"""书桌「我的书房」随 App 带的东西(没网也能看):四幅书斋、头像、各书封面上的题图、案头一句。
都从网站那一份来,两边看到的是同一张图、同一句话。apps/desk/ship.sh 归档前会跑;平时改了图 / 名句 / 加了书也跑一遍。
  python3 scripts/desk/build-shufang-art.py
"""
import json, re, shutil
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'apps/desk/ShufangArt'
shutil.rmtree(OUT, ignore_errors=True)
OUT.mkdir(parents=True)

for f in sorted((ROOT / 'public/scene').glob('shufang-*.webp')):
    shutil.copy(f, OUT / f.name)
for f in sorted((ROOT / 'public/avatars').glob('*.webp')):
    shutil.copy(f, OUT / f'avatar-{f.name}')

# 题图只用它的透明度(界面上染成纸色),缩到 420 见方
books = json.loads((ROOT / 'apps/desk/Desk/Model/study-sizes.json').read_text())['books']
none = []
for bid, keys in books.items():
    corpus, slug = keys[0].split(':')
    meta = ROOT / f'src/data/{corpus}/texts.json'
    rows = json.loads(meta.read_text()) if meta.exists() and corpus != 'yijing' else []
    rows = rows if isinstance(rows, list) else rows.get('texts', [])
    art = next((r.get('art') for r in rows if r.get('slug') == slug), None)
    if not art:
        none.append(bid)
        continue
    a = Image.open(ROOT / f"public/book-art/{corpus}/{art['file']}").convert('RGBA').getchannel('A').resize((420, 420), Image.LANCZOS)
    im = Image.new('RGBA', a.size, (255, 255, 255, 0))
    im.putalpha(a)
    im.save(OUT / f'art-{bid}.webp', quality=40, alpha_quality=70, method=6, exact=True)

# 案头一句:与网站 scene.js 的 lineOfDay 同一条规矩(28 字以内,次序不变),同一天、同一份书单两边出同一句
n16 = lambda s: len(s.encode('utf-16-le')) // 2
quotes = [[re.sub(r'([，。；：、]) +', r'\1', m['q']), m['label'], m['corpus'], m['slug'], m['ch']] for m in json.loads((ROOT / 'src/data/mingju.json').read_text()) if n16(m['q']) <= 28]
(OUT / 'quotes.json').write_text('[\n' + ',\n'.join(json.dumps(q, ensure_ascii=False, separators=(',', ':')) for q in quotes) + '\n]\n')
size = sum(f.stat().st_size for f in OUT.iterdir())
print(f'→ {OUT.relative_to(ROOT)}:{len(list(OUT.iterdir()))} 个文件 {size // 1024} KB · 名句 {len(quotes)} 条 · 没有题图:{none}')
