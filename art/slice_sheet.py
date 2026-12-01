import sys, json
from PIL import Image
import numpy as np
from scipy import ndimage
src=sys.argv[1]
im=np.asarray(Image.open(src).convert('RGB')).astype(int)
H,W,_=im.shape
bg=np.median(np.concatenate([im[:8].reshape(-1,3),im[-8:].reshape(-1,3),im[:,:8].reshape(-1,3),im[:,-8:].reshape(-1,3)]),axis=0)
dist=np.sqrt(((im-bg)**2).sum(-1))
near=dist<30
# background = near-bg pixels connected to the border
lab,n=ndimage.label(near)
border=set(np.unique(np.concatenate([lab[0],lab[-1],lab[:,0],lab[:,-1]])))-{0}
bgmask=np.isin(lab,list(border))
fg=~bgmask
fg=ndimage.binary_opening(fg,iterations=1)
# rows
rows=fg.sum(1)>0
bands=[];inb=False
for y,v in enumerate(rows):
    if v and not inb: s=y;inb=True
    if not v and inb:
        if y-s>60: bands.append((s,y))
        inb=False
if inb: bands.append((s,H))
print('bands',bands)
frames=[]
for (y0,y1) in bands:
    cols=fg[y0:y1].sum(0)>0
    segs=[];inb=False
    for x,v in enumerate(cols):
        if v and not inb: s=x;inb=True
        if not v and inb:
            if x-s>25: segs.append((s,x))
            inb=False
    if inb: segs.append((s,W))
    frames.append([(x0,x1) for x0,x1 in segs])
    print(len(segs),segs)
json.dump({'bands':bands,'frames':frames,'bg':bg.tolist()},open('slices.json','w'))
rgba=np.dstack([im,np.where(fg,255,0)]).astype(np.uint8)
Image.fromarray(rgba,'RGBA').save('keyed.png')
