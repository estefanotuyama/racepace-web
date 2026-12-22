import json,glob,math,statistics as st,bisect,collections
L=json.load(open('race/session_laptimes.json')); no=lambda v:v in(None,'None')
rows={(L['drv'][i],int(L['lap'][i])):{k:L[k][i] for k in L} for i in range(len(L['drv']))}
tel={}
for p in glob.glob('race/*_tel.json'):
    d,l=p.split('/')[1].split('__'); tel[(d,int(l.split('_')[0]))]=json.load(open(p))['tel']
# reference polyline: 1 m bins from a dense lap, then snap distance
P=[]
for k in [('VER',50),('PIA',50),('NOR',50),('ANT',50),('HAM',50),('RUS',50)]:
    t=tel[k]; P+=[(t['distance'][i]/t['distance'][-1],t['x'][i]/10,t['y'][i]/10,t['z'][i]/10) for i in range(len(t['x']))]
P.sort(); N=1300; ref=[]
for b in range(N):
    q=[p for p in P[bisect.bisect_left(P,((b-1)/N,)):bisect.bisect_right(P,((b+1)/N,9e9))]]
    w=2
    while len(q)<3: w+=1; q=P[bisect.bisect_left(P,((b-w)/N,)):bisect.bisect_right(P,((b+w)/N,9e9))]
    ref.append(tuple(st.mean(p[j] for p in q) for j in (1,2,3)))
cum=[0]
for a,b in zip(ref,ref[1:]+ref[:1]): cum.append(cum[-1]+math.dist(a[:2],b[:2]))
print('ref length',round(cum[-1]))
def proj(x,y,h):
    best=(9e9,0,0)
    c=int(h*N)
    for k in range(c-30,c+30):
        a=ref[k%N];b=ref[(k+1)%N];dx,dy=b[0]-a[0],b[1]-a[1];n=dx*dx+dy*dy or 1e-9;u=max(0,min(1,((x-a[0])*dx+(y-a[1])*dy)/n))
        px,py=a[0]+u*dx,a[1]+u*dy;d=math.hypot(x-px,y-py)
        if d<best[0]: best=(d,cum[k%N]+u*math.sqrt(n),((x-px)*-dy+(y-py)*dx)/math.sqrt(n))
    return best
lat=[];anch=collections.defaultdict(list)
for (d,l),t in tel.items():
    r=rows.get((d,l))
    if not r or r['status']!='1' or not no(r['pin']) or not no(r['pout']) or l<3 or l%4: continue
    D=t['distance'];T=t['time']
    for i in range(5,len(T)-5,9): lat.append(proj(t['x'][i]/10,t['y'][i]/10,D[i]/D[-1])[2])
    for s in('s1T','s2T'):
        if no(r[s]): continue
        q=r[s]-r['lST']; j=bisect.bisect(T,q)
        if 0<j<len(T):
            u=(q-T[j-1])/(T[j]-T[j-1]); x=(t['x'][j-1]+u*(t['x'][j]-t['x'][j-1]))/10;y=(t['y'][j-1]+u*(t['y'][j]-t['y'][j-1]))/10
            anch[s].append((proj(x,y,(D[j-1]+u*(D[j]-D[j-1]))/D[-1])[1],t['speed'][j],d))
a=sorted(abs(v) for v in lat); print('sideways spread, all cars m: median',round(a[len(a)//2],2),'p95',round(a[int(len(a)*.95)],2),'n',len(a))
for s,v in anch.items():
    m=st.median(x[0] for x in v); e=sorted(abs(x[0]-m) for x in v); et=sorted(abs(x[0]-m)/(x[1]/3.6) for x in v if x[1]>50)
    print(s,'along-track error at timing line m: median',round(e[len(e)//2],1),'p95',round(e[int(.95*len(e))],1),'| s median',round(et[len(et)//2],3),'p95',round(et[int(.95*len(et))],3))
json.dump({'ref':ref,'cum':cum},open('pov/yas_ref.json','w'))
# lap 57: VER v PIA
b0=rows[('VER',57)]['lST']
for d in('VER','PIA'):
    r=rows[(d,57)];print(d,57,{k:round(r[k]-b0,3) if not no(r[k]) else None for k in('lST','s1T','s2T','sesT')},r['vst'],r['vi1'],r['vi2'])
def pos(d,tm):
    r=rows[(d,57)];t=tel[(d,57)];q=b0+tm-r['lST'];j=min(max(bisect.bisect(t['time'],q),1),len(t['time'])-1);u=(q-t['time'][j-1])/(t['time'][j]-t['time'][j-1]);f=lambda k:t[k][j-1]+u*(t[k][j]-t[k][j-1])
    return proj(f('x')/10,f('y')/10,f('distance')/t['distance'][-1])[1],f('speed')
for tm in range(2,88,3):
    a,b=pos('VER',tm),pos('PIA',tm);print(tm,round(a[0]),'gap m',round(a[0]-b[0],1),'speeds',round(a[1]),round(b[1]))
