import lzma,json,collections
def odd(l):
    o=[];x=y=0
    for i in range(0,len(l),2): x+=l[i];y+=l[i+1];o.append((x,y))
    return o
def wczytaj(f):
    """obszary: (tagi, [pierścienie]) – pierścienie razem, parzystość rozstrzyga dziury"""
    W={};R=[];o=[]
    for l in lzma.open(f,'rt'):
        q=json.loads(l)
        if q[0]=='r': R.append(q)
        else:
            p=odd(q[3]); W[q[1]]=p
            if p[0]==p[-1] and q[2] and len(p)>3: o.append((q[2],[p]))
    for _,i,t,cz in R:
        s=[W[a] for a,_r in cz if a in W]; pier=[]; kon=collections.defaultdict(list)
        zam=[p for p in s if p[0]==p[-1]]; ot=[p for p in s if p[0]!=p[-1]]
        while ot:
            p=list(ot.pop()); zm=True
            while p[0]!=p[-1] and zm:
                zm=False
                for k,q in enumerate(ot):
                    if q[0]==p[-1]: p+=q[1:]
                    elif q[-1]==p[-1]: p+=q[::-1][1:]
                    elif q[-1]==p[0]: p=q[:-1]+p
                    elif q[0]==p[0]: p=q[::-1][:-1]+p
                    else: continue
                    ot.pop(k); zm=True; break
            zam.append(p if p[0]==p[-1] else p+[p[0]])
        if zam: o.append((t,zam))
    return o
class Raster:
    """rastrowa maska obszarów, oczko 10 (ok. 7 × 11 m)"""
    def __init__(s,x0,y0,x1,y1,o=10):
        import numpy as np; s.o=o; s.x0,s.y0=x0,y0; s.w=(x1-x0)//o+1; s.h=(y1-y0)//o+1; s.a=np.zeros((s.h,s.w),np.uint8)
    def dodaj(s,pier,w=1):
        import cv2,numpy as np
        P=[np.array([((a-s.x0)/s.o,(b-s.y0)/s.o) for a,b in p],np.float32) for p in pier]
        lo=np.min([p.min(0) for p in P],0).astype(int)-1; hi=np.max([p.max(0) for p in P],0).astype(int)+2
        lo=np.maximum(lo,0); hi=np.minimum(hi,[s.w,s.h])
        if (hi<=lo).any(): return
        m=np.zeros((hi[1]-lo[1],hi[0]-lo[0]),np.uint8); cv2.fillPoly(m,[np.round(p-lo).astype(np.int32) for p in P],1)
        s.a[lo[1]:hi[1],lo[0]:hi[0]]|=(m*w).astype(np.uint8)
    def __call__(s,x,y):
        i,j=int((y-s.y0)//s.o),int((x-s.x0)//s.o); return int(s.a[i,j]) if 0<=i<s.h and 0<=j<s.w else 0
