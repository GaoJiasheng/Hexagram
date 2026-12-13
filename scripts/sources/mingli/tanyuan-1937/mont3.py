import sys
from PIL import Image, ImageDraw
S=sys.argv[1]; a=int(sys.argv[2]); b=int(sys.argv[3]); out=sys.argv[4]
ims=[]
for p in range(a,b+1):
    im=Image.open(f"{S}/pg/p-{p:03d}.png")
    W,H=im.size
    if p%2==0: c=im.crop((55,330,150,H))
    else: c=im.crop((455,20,560,470))
    ims.append((p,c))
w=sum(i.width+10 for _,i in ims); h=max(i.height for _,i in ims)+22
M=Image.new('L',(w,h),255); x=0; dr=ImageDraw.Draw(M)
for p,i in ims:
    M.paste(i,(x,22)); dr.text((x+2,4),str(p),fill=0); x+=i.width+10
M.save(out); print(M.size)
