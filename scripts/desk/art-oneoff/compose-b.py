import json,os,math
from PIL import Image, ImageDraw, ImageFont
R='/Users/gavin/work/hexagram/'; B=R+'scripts/.cache/desk-art/books/'; OUT=R+'scripts/.cache/desk-art/guanshu-covers/'
os.makedirs(OUT,exist_ok=True)
books=json.load(open(R+'src/data/books/index.json'))
SONG='/System/Library/Fonts/Supplemental/Songti.ttc'
def font(sz,i=1): return ImageFont.truetype(SONG,max(8,int(sz)),index=i)
INK=(42,38,35); SEAL=(199,71,48); W,H=600,900
def lines(t):
    n=len(t)
    if n<=5: return [t]
    k=2 if n<=10 else 3
    sz=math.ceil(n/k); return [t[i:i+sz] for i in range(0,n,sz)]
def hexc(h): return tuple(int(h[i:i+2],16) for i in (1,3,5))
def cover(b):
    fp=B+b['slug']+'/cover-b.png'
    if not os.path.exists(fp): return None
    im=Image.open(fp).convert('RGB').resize((W,H),Image.LANCZOS); d=ImageDraw.Draw(im)
    ls=lines(b['title']); nl=len(ls); m=max(len(l) for l in ls)
    sz=min({1:110,2:84,3:64}[nl],520/m); f=font(sz); cy=118 if nl==1 else 100 if nl==2 else 88
    for i,l in enumerate(ls):
        sp=sz*0.08; tw=sum(d.textlength(c,font=f) for c in l)+sp*(len(l)-1); x=(W-tw)/2
        for c in l: d.text((x,cy+i*sz*1.1),c,font=f,fill=INK,anchor='lm'); x+=d.textlength(c,font=f)+sp
    ly=cy+(nl-1)*sz*1.1+sz*0.68; d.rectangle([W*.4,ly,W*.6,ly+3],fill=hexc(b['accent']))
    a=b['author'];  a=a if len(a)<=16 else a[:16]+'…'
    d.text((W/2,ly+26),a,font=font(20,6),fill=(90,82,74),anchor='mm')
    s=42; cx,cyy=W-52,48; d.rounded_rectangle([cx-s/2,cyy-s/2,cx+s/2,cyy+s/2],radius=s*.16,fill=SEAL); d.text((cx,cyy),'书',font=font(s*.68),fill=(255,255,255),anchor='mm')
    return im
lab=font(15,6); tiles=[]
for b in books:
    im=cover(b)
    if im: im.save(B+b['slug']+'/cover-b.mock.jpg',quality=88)
    tiles.append((b,im))
cw,ch,g=300,450,12
for p in range(math.ceil(len(tiles)/30)):
    S=Image.new('RGB',(g+5*(cw+g),g+6*(ch+g+20)),(245,240,232)); d=ImageDraw.Draw(S)
    for i,(b,im) in enumerate(tiles[p*30:(p+1)*30]):
        x=g+(i%5)*(cw+g); y=g+(i//5)*(ch+g+20)
        if im: S.paste(im.resize((cw,ch),Image.LANCZOS),(x,y))
        else: d.rectangle([x,y,x+cw-1,y+ch-1],outline=(190,185,175))
        d.text((x,y+ch+3),b['slug'],font=lab,fill=INK,anchor='lt')
    S.save(OUT+'contact-%02d.jpg'%(p+1),quality=86)
print('ok')
