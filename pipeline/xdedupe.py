"""Drop extra photos that look the same as one already shown (perceptual hash). Run right after extras.py."""
import json
from PIL import Image
def ah(p):
    im=Image.open(p).convert('L').resize((16,16));px=list(im.getdata());m=sum(px)/256
    return sum(1<<i for i,v in enumerate(px) if v>m)
tot=0
for key in ['atomic','cirque','holotaco','ilnp','maniology','mooncat']:
    f=f'out/catalog/{key}.json';d=json.load(open(f));drop=0
    for it in d['items']:
        if not it.get('x'):continue
        hs=[ah('out/'+q) for q in [it['img']]+([it['img2']] if it.get('img2') else [])]
        keep=[]
        for q in it['x']:
            h=ah('out/'+q)
            if min(bin(h^g).count('1') for g in hs)<=40: drop+=1;continue
            hs.append(h);keep.append(q)
        keep=keep[:2]
        if keep: it['x']=keep
        else: it['x']=[]  # none left: remember that, so the next run doesn't fetch them again
    json.dump(d,open(f,'w'),ensure_ascii=False,separators=(',',':'));print(key,'dropped',drop);tot+=drop
