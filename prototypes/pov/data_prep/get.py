import urllib.request,urllib.parse,sys,os,json
from concurrent.futures import ThreadPoolExecutor
B="https://raw.githubusercontent.com/TracingInsights/2026/main/"
def g(p):
    o='pov/'+p.replace('/','__')
    if not os.path.exists(o): open(o,'wb').write(urllib.request.urlopen(B+urllib.parse.quote(p),timeout=30).read())
    return o
no=lambda v:v in(None,'None')
for ev in ('Abu Dhabi','Belgian','United States'):
    d=json.load(open(g(f'{ev} Grand Prix/Qualifying/session_laptimes.json')))
    best={}
    for i,t in enumerate(d['time']):
        if not no(t) and d['del'][i] is not True and (d['drv'][i] not in best or t<best[d['drv'][i]][0]): best[d['drv'][i]]=(t,int(d['lap'][i]),d.get('qs',[None]*9999)[i])
    top=sorted((v,k) for k,v in best.items())[:6]; print(ev,top)
    ps=[f'{ev} Grand Prix/Qualifying/{k}/{v[1]}_tel.json' for v,k in top]+[f'{ev} Grand Prix/Qualifying/corners.json']
    with ThreadPoolExecutor(8) as p: list(p.map(g,ps))
