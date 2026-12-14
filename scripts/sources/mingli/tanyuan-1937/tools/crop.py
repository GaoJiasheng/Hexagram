# 用法: python3 crop.py <pdf> <页> <输出目录>
# 400dpi 渲一页,竖切四块(右→左 s1..s4,块间各重叠 8%,防切在一列字的边线上丢圈点)
import sys, subprocess, os
from PIL import Image
pdf, p, out = sys.argv[1], int(sys.argv[2]), sys.argv[3]
os.makedirs(out, exist_ok=True)
base = f"{out}/p-{p:03d}"
if not os.path.exists(base + ".png"):
    subprocess.run(["pdftoppm", "-r", "400", "-f", str(p), "-l", str(p), "-png", "-singlefile", pdf, base], check=True)
im = Image.open(base + ".png").convert("L")
W, H = im.size; step = W / 4; ov = int(W * 0.08)
for i in range(4):
    r = W - int(step * i); l = W - int(step * (i + 1))
    im.crop((max(0, l - ov), 0, min(W, r + ov), H)).save(f"{base}-s{i+1}.png")
im.resize((W // 4, H // 4)).save(f"{base}-thumb.png")
print(base, W, H)
