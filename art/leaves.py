"""Leaf cards: a photographed twig from ez-tree (MIT) on the left, a palm frond drawn here on the right."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
S=4; N=512; r=np.random.default_rng(3)
twig=Image.open('/home/claude/tex/eztree/img/16_ME.png').convert('RGBA').resize((N,N),Image.LANCZOS)
f=Image.new('RGBA',(N*S,N*S),(0,0,0,0)); d=ImageDraw.Draw(f); cx=N*S/2
for i in range(150):                                                      # leaflets, longest a third of the way up
    t=(i+.5)/150; y=N*S*(1-.02-t*.97); L=N*S*.47*np.sin(np.pi*min(1,(.12+t*.88)))**.62*(1-.35*t); w=N*S*.0105
    for s in(-1,1):
        a=np.radians(58-30*t+r.normal(0,4)); ex=cx+s*np.cos(np.pi/2-a)*L*r.uniform(.9,1.04); ey=y-np.sin(np.pi/2-a)*L*.55+L*.16; mx,my=(cx+ex)/2,(y+ey)/2-L*.05; g=r.uniform(.72,1.12); col=tuple(int(q*g) for q in((62,96,38) if r.random()<.85 else (104,112,48)))
        nx,ny=-(ey-y),(ex-cx); l=np.hypot(nx,ny); nx,ny=nx/l*w,ny/l*w; d.polygon([(cx,y),(mx+nx,my+ny),(ex,ey),(mx-nx,my-ny)],fill=col+(255,)); d.line([(cx,y),(mx,my),(ex,ey)],fill=tuple(int(q*1.25) for q in col)+(255,),width=3)
d.line([(cx,N*S),(cx,N*S*.03)],fill=(120,118,62,255),width=S*5); f=f.resize((N,N),Image.LANCZOS)
A=Image.new('RGBA',(N*2,N)); A.paste(twig,(0,0)); A.paste(f,(N,0)); a=np.asarray(A).astype(float); al=a[...,3:]/255
for k,(x0,x1) in enumerate(((0,N),(N,2*N))):                               # carry leaf colour under the cut-out so mipmaps have no dark rim
    c=a[:,x0:x1,:3]; m=al[:,x0:x1]; mean=(c*m).sum((0,1))/m.sum(); q=c*m+mean*(1-m)
    for rad in(2,6,18): b=np.asarray(Image.fromarray(np.uint8(np.clip(c*m,0,255))).filter(ImageFilter.GaussianBlur(rad))).astype(float); bw=np.asarray(Image.fromarray(np.uint8(m[...,0]*255)).filter(ImageFilter.GaussianBlur(rad))).astype(float)[...,None]/255; q=np.where(m>.5,c,np.where(bw>.06,b/np.maximum(bw,.06),q))
    a[:,x0:x1,:3]=np.where(m>.5,c,q); print(k,mean.round())
Image.fromarray(np.uint8(np.clip(a,0,255)),'RGBA').save('site/assets/leaves.webp',quality=88,method=6,exact=True); sm=np.uint8(np.clip(a,0,255)); lo=Image.fromarray(sm[...,:3]).resize((512,256),Image.LANCZOS); lo.putalpha(Image.fromarray(sm[...,3]).resize((512,256),Image.LANCZOS)); lo.save('site/assets/lo/leaves.webp',quality=84,method=6,exact=True)   # colour and cut-out shrink separately, or the edges bleach
B=Image.new('RGB',(1024,512),(150,180,210)); B.paste(Image.open('site/assets/leaves.webp'),(0,0),Image.open('site/assets/leaves.webp')); B.save('/tmp/leaves.jpg'); import os; print(os.path.getsize('site/assets/leaves.webp')//1024,'KB')
