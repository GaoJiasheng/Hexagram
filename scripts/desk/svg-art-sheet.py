#!/usr/bin/env python3
"""观象 · 书桌 —— 把 svg-art-compare.mjs 出的 PNG 拼成对照图:每张一页,左浏览器、右 App,上 iPad 宽(浅、深)、下手机宽;另出一份 index.txt。
用法:python3 scripts/desk/svg-art-sheet.py <目录> <成品目录>
      python3 scripts/desk/svg-art-sheet.py --diff <目录>    全量过像素:两边都糊一下再比(字的粗细不算差),按差得最多的一块排,写 <目录>/pixels.txt"""
import json, os, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

if sys.argv[1] == '--diff':
    src, res = sys.argv[2], []
    for p in json.load(open(os.path.join(src, 'picked.json'))):
        a, b = (Image.open(os.path.join(src, f"{p['name']}-680-light{s}.png")).convert('RGB') for s in ('.web', ''))
        if abs(a.height - b.height) > 2: res.append((999, p['name'], f'高不一样 {a.size} {b.size}')); continue
        b = b.resize(a.size) if a.size != b.size else b
        soft = lambda im: im.filter(ImageFilter.GaussianBlur(5)).resize((a.width // 6, a.height // 6), Image.BOX)
        d = ImageChops.difference(soft(a), soft(b)).convert('L')
        m = d.getextrema()[1]
        at = d.point(lambda v: 255 if v == m else 0).getbbox()
        res.append((m, p['name'], f'在 ({at[0] * 6 // 2},{at[1] * 6 // 2}) 附近'))
    res.sort(reverse=True)
    open(os.path.join(src, 'pixels.txt'), 'w').write('\n'.join(f'{m}\t{n}\t{w}' for m, n, w in res) + '\n')
    print(f'{len(res)} 张;差值最大的:'); [print(' ', *r) for r in res[:40]]
    sys.exit()

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
FONT = os.path.join(os.path.dirname(__file__), '../../apps/desk/Desk/Fonts/NotoSerifSC-Regular.ttf')
f = lambda n: ImageFont.truetype(FONT, n)
GAP, HEAD, W = 24, 96, 1360
lines = []
for i, p in enumerate(json.load(open(os.path.join(src, 'picked.json'))), 1):
    rows = []
    for w, mode, label in ((680, 'light', 'iPad 宽 680 · 浅色'), (680, 'dark', 'iPad 宽 680 · 深色'), (360, 'light', '手机宽 360 · 浅色')):
        a, b = (Image.open(os.path.join(src, f"{p['name']}-{w}-{mode}{s}.png")).convert('RGB') for s in ('.web', ''))
        # 手机宽那一档按原像素放(看小字糊不糊);App 是 3 倍、浏览器是 2 倍,都缩放到 1080 / 1360 宽
        t = 1080 if w == 360 else W
        fit = lambda im: im if im.width == t else im.resize((t, round(im.height * t / im.width)), Image.LANCZOS)
        rows.append((label, fit(a), fit(b)))
    H = HEAD + sum(max(a.height, b.height) + 40 + GAP for _, a, b in rows)
    im = Image.new('RGB', (W * 2 + GAP * 3, H), '#8a8a8a')
    d = ImageDraw.Draw(im)
    head = f"{i:02d}  {p['title']} · 第 {p['ch']} 章《{p['chTitle']}》第 {p['block']} 块   [{' '.join(p['feats'])}]"
    d.text((GAP, 12), head, font=f(30), fill='white')
    d.text((GAP, 54), '左:浏览器(同一张 SVG)   右:书桌 App      图注:' + p['cap'][:70], font=f(24), fill='white')
    y = HEAD
    for label, a, b in rows:
        d.text((GAP, y), label, font=f(24), fill='white')
        im.paste(a, (GAP, y + 36)); im.paste(b, (GAP * 2 + W, y + 36))
        y += max(a.height, b.height) + 40 + GAP
    name = f"{i:02d}-{p['name']}.png"
    im.save(os.path.join(out, name), optimize=True)
    lines.append(f"{name}\t{p['title']}\t第 {p['ch']} 章《{p['chTitle']}》\t第 {p['block']} 块\t{' '.join(p['feats'])}\t{p['cap']}")
open(os.path.join(out, 'index.txt'), 'w').write('文件\t书\t章\t块(文章里从 0 数)\t写法\t图注\n' + '\n'.join(lines) + '\n')
print(f'{len(lines)} 张 → {out}')
