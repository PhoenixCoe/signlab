"""Find every tile in the official alphabet drawings (TSRGD Schedule 17 Parts 1 and 2)."""
import json, os, sys
import numpy as np
from PIL import Image

ROWS = [list('ABCDEFGHIJKLMNO'), list('PQRSTUVWXYZabcde'), list('fghijklmnopqrstuvw'),
        ['x','y','z','(',')','-',':','.',',',"'",'′','″','slashA','/','£','%','&','?'],
        list('1234567890')+['¼','½','¾','⅓','⅔']]

def runs(mask, join):
    out=[]; s=None
    for i,v in enumerate(list(mask)+[False]):
        if v and s is None: s=i
        if not v and s is not None:
            if out and s-out[-1][1] < join: out[-1][1]=i
            else: out.append([s,i])
            s=None
    return out

def load(path, dark):
    g=np.asarray(Image.open(path).convert('L'),float)
    # coverage of the tile colour: 1 inside a tile, 0 on the page
    return np.clip((255-g)/(255-33),0,1) if dark else np.clip((g-33)/(255-33),0,1)

def tiles(path, dark):
    c=load(path,dark)
    cols_any=(c>0.5)
    bands=runs(cols_any.sum(1) > c.shape[1]*0.16, 3)
    bands=[b for b in bands if b[1]-b[0]>20]
    out=[]
    for (y0,y1) in bands[:5]:
        edge=np.max(np.concatenate([c[y0:y0+3], c[y1-3:y1]]),axis=0)
        rs=runs(edge>0.04, 5)
        row=[]
        for x0,x1 in rs:
            w=float(edge[x0:x1].sum()) if edge[x0:x1].min()>0.5 else float(x1-x0-2+edge[x0]+edge[x1-1])
            row.append(dict(x0=x0,x1=x1,y0=y0,y1=y1,w=w))
        # sub-pixel height from the columns just inside each tile
        col=np.median(np.stack([c[max(0,y0-2):y1+2, t['x0']+1] for t in row]),axis=0)
        h=float(col.sum())
        for t in row: t['h']=h
        out.append(row)
    return out

if __name__=='__main__':
    for p,d in (('g814',True),('g815',False)):
        t=tiles(os.path.join(sys.argv[1], f'{p}.gif'),d)
        print(p, [len(r) for r in t], 'want', [len(r) for r in ROWS], 'h', [round(r[0]['h'],2) for r in t])
