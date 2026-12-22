import json,math,sys,bisect,statistics as st
name,seedp,tum=sys.argv[1:4]
t=json.load(open(seedp))['tel']
raw=[(x/10,y/10,z/10) for v in json.load(open(f'pov/raw_{name}.json')).values() for _,x,y,z in v]
def resample(P,step):
    P=P+[P[0]];c=[0]
    for a,b in zip(P,P[1:]): c.append(c[-1]+math.dist(a[:2],b[:2]))
    n=round(c[-1]/step);o=[];j=1
    for k in range(n):
        d=c[-1]*k/n
        while c[j]<d: j+=1
        u=(d-c[j-1])/((c[j]-c[j-1]) or 1);o.append(tuple(P[j-1][q]+u*(P[j][q]-P[j-1][q]) for q in range(len(P[0]))))
    return o,c[-1]
class Line:
    def __init__(s,P):
        s.P=P;s.n=len(P);s.g={}
        for i,p in enumerate(P): s.g.setdefault((int(p[0]//40),int(p[1]//40)),[]).append(i)
        s.c=[0]
        for i in range(s.n): s.c.append(s.c[-1]+math.dist(P[i][:2],P[(i+1)%s.n][:2]))
    def near(s,x,y):
        gx,gy=int(x//40),int(y//40);I=[i for a in(-1,0,1) for b in(-1,0,1) for i in s.g.get((gx+a,gy+b),())]
        if not I: return None
        i=min(I,key=lambda i:(s.P[i][0]-x)**2+(s.P[i][1]-y)**2);best=None
        for k in(i-1,i):
            a,b=s.P[k%s.n],s.P[(k+1)%s.n];dx,dy=b[0]-a[0],b[1]-a[1];n=dx*dx+dy*dy or 1e-9;u=max(0,min(1,((x-a[0])*dx+(y-a[1])*dy)/n));e=(x-a[0]-u*dx,y-a[1]-u*dy);d=math.hypot(*e)
            if best is None or d<best[0]: best=(d,s.c[k%s.n]+u*math.sqrt(n),(-e[0]*dy+e[1]*dx)/math.sqrt(n))
        return best
seed=[(x/10,y/10,z/10) for x,y,z in zip(t['x'],t['y'],t['z'])]
P,_=resample(seed,5); L=None
for it,(tol,step) in enumerate(((float(sys.argv[4]) if len(sys.argv)>4 else 14,4),(4,3),(2,2))):
    L=Line(P); q=sorted((r[1],p) for p in raw if (r:=L.near(p[0],p[1])) and r[0]<tol)
    S=[a for a,_ in q];tot=L.c[-1];m=int(tot/step);O=[]
    for k in range(m):
        d=tot*k/m;h=step*.8;i=bisect.bisect_left(S,d-h);j=bisect.bisect_right(S,d+h)
        while j-i<4 and h<30: h*=1.4;i=bisect.bisect_left(S,d-h);j=bisect.bisect_right(S,d+h)
        w=q[i:j]
        if w: O.append(tuple(st.median(p[c] for _,p in w) for c in range(3)))
    P,le=resample(O,step)
L=Line(P);dev=sorted(r[0] for p in raw if (r:=L.near(p[0],p[1])) and r[0]<30)
print(name,'reference length m',round(le,1),'z range',round(max(p[2] for p in P)-min(p[2] for p in P),1),'| raw samples',len(raw),'sideways from line m: median',round(dev[len(dev)//2],2),'p90',round(dev[int(.9*len(dev))],2),'p99',round(dev[int(.99*len(dev))],2))
# align the independent centreline
C=[tuple(map(float,l.split(','))) for l in open(f'tum/{tum}.csv') if l[0]!='#']
def fit(A,B):
    n=len(A);ma=[sum(a[i] for a in A)/n for i in(0,1)];mb=[sum(b[i] for b in B)/n for i in(0,1)]
    a=sum((p[0]-ma[0])*(q[0]-mb[0])+(p[1]-ma[1])*(q[1]-mb[1]) for p,q in zip(A,B));b=sum((p[0]-ma[0])*(q[1]-mb[1])-(p[1]-ma[1])*(q[0]-mb[0]) for p,q in zip(A,B));v=sum((p[0]-ma[0])**2+(p[1]-ma[1])**2 for p in A)
    c,s=a/v,b/v;return lambda p:(mb[0]+c*(p[0]-ma[0])-s*(p[1]-ma[1]),mb[1]+s*(p[0]-ma[0])+c*(p[1]-ma[1])),math.hypot(c,s)
R,_=resample(P,le/400);best=None
for rev in(0,1):
    c2,_=resample(C[::-1] if rev else C,resample(C,5)[1]/400);c2=c2[:400];r=R[:400];k0=min(len(c2),len(r))
    for sh in range(0,k0,4):
        A=[c2[(i+sh)%k0] for i in range(k0)];f,sc=fit(A,r[:k0]);e=st.mean(math.dist(f(a)[:2],b[:2]) for a,b in zip(A,r))
        if best is None or e<best[0]: best=(e,f,sc,rev)
e,f,sc,rev=best;Cc=C[::-1] if rev else C;T=[(*f(p),*( (p[3],p[2]) if rev else (p[2],p[3]))) for p in Cc]
for _ in range(30):
    pr=[];src=[]
    for o,p in zip(Cc,T):
        r=L.near(p[0],p[1])
        if r and r[0]<25: i=bisect.bisect_right(L.c,r[1])-1;a,b=P[i%len(P)],P[(i+1)%len(P)];u=(r[1]-L.c[i])/((L.c[i+1]-L.c[i]) or 1) if i+1<len(L.c) else 0;pr.append((a[0]+u*(b[0]-a[0]),a[1]+u*(b[1]-a[1])));src.append(o)
    f,sc=fit(src,pr);T=[(*f(p),*( (p[3],p[2]) if rev else (p[2],p[3]))) for p in Cc]
LC=Line(T);off=[LC.near(p[0],p[1]) for p in P];a=sorted(abs(o[2]) for o in off if o)
print('  vs independent centreline: scale',round(sc,4),'matched',len([o for o in off if o]),'of',len(P),'| offset m median',round(a[len(a)//2],2),'p90',round(a[int(.9*len(a))],2),'max',round(a[-1],1))
hw=lambda d:T[min(bisect.bisect_right(LC.c,d)-1,len(T)-1)]
out=[];
for p,o in zip(P,off):
    if o: w=hw(o[1]);out.append((*p,o[2],w[2],w[3]))
    else: out.append((*p,0,6.5,6.5))
json.dump(out,open(f'pov/{name}_line.json','w'))
print('  offset every ~4%:',[round(out[int(k*len(out)/25)][3],1) for k in range(25)])
