import json, sys
import numpy as np
from PIL import Image
d=json.load(open('slices.json')); keyed=Image.open('keyed.png'); A=np.asarray(keyed)[:,:,3]>0
out_png, out_json = sys.argv[1], sys.argv[2]
ids=["blond","ponytail","astronaut"]
rows=[]
for bi,((y0,y1),segs) in enumerate(zip(d['bands'],d['frames'])):
    widths=sorted(x1-x0 for x0,x1 in segs); med=widths[len(widths)//2]
    fixed=[]
    for x0,x1 in segs:
        if x1-x0>1.6*med and bi<2:
            cols=A[y0:y1,x0:x1].sum(0); mid=(x1-x0)//2; lo,hi=mid-60,mid+60
            cut=x0+lo+int(np.argmin(cols[lo:hi])); fixed+= [(x0,cut),(cut,x1)]
        else: fixed.append((x0,x1))
    crops=[]
    for x0,x1 in fixed:
        c=keyed.crop((x0,y0,x1,y1)); bb=c.getbbox(); crops.append(c.crop(bb))
    rows.append(crops)
    print(ids[bi],len(crops))
groups={}
for i,crops in enumerate(rows):
    if len(crops)==12: g=dict(idle=crops[0:3],run=crops[3:6],jump=crops[6:9],climb=crops[9:12])
    elif len(crops)==11: g=dict(idle=crops[0:3],run=crops[3:6],jump=crops[6:8],climb=crops[8:11])
    else: raise SystemExit(f'row {i}: {len(crops)} frames')
    groups[ids[i]]=g
SCALE=0.5
allc=[c for g in groups.values() for fr in g.values() for c in fr]
CW=int(max(c.width for c in allc)*SCALE)+4; CH=int(max(c.height for c in allc)*SCALE)+4
ncol=max(sum(len(v) for v in g.values()) for g in groups.values())
sheet=Image.new('RGBA',(CW*ncol,CH*len(groups)),(0,0,0,0)); atlas={'cell':{'w':CW,'h':CH},'characters':{}}
for r,(name,g) in enumerate(groups.items()):
    col=0; atlas['characters'][name]={}
    for anim,frs in g.items():
        atlas['characters'][name][anim]=[]
        for c in frs:
            s=c.resize((max(1,int(c.width*SCALE)),max(1,int(c.height*SCALE))),Image.LANCZOS)
            x=col*CW+(CW-s.width)//2; y=r*CH+CH-2-s.height   # bottom-aligned (feet on baseline)
            sheet.alpha_composite(s,(x,y)); atlas['characters'][name][anim].append([col*CW,r*CH]); col+=1
sheet.save(out_png); json.dump(atlas,open(out_json,'w'),indent=1)
print(sheet.size, CW, CH)
