import json,urllib.request,time
def get(p):
    for a in range(5):
        try: return json.load(urllib.request.urlopen('https://api.openf1.org/v1/'+p,timeout=60))
        except Exception as e: time.sleep(3*(a+1)); err=e
    raise err
S=get('sessions?year=2026&session_name=Qualifying'); k=[s['session_key'] for s in S if 'Spa' in s['location'] or s['circuit_short_name'].startswith('Spa')][0]; print(k)
for sk,n in ((k,'spa'),(11436,'yas')):
    out={}
    for d in (12,3,81,44,63): out[d]=[(r['date'],r['x'],r['y'],r['z']) for r in get(f'location?session_key={sk}&driver_number={d}') if r['x'] or r['y']]; time.sleep(.5)
    json.dump(out,open(f'pov/raw_{n}.json','w')); print(n,{k:len(v) for k,v in out.items()})
