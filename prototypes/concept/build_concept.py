"""Concept sketch: reuses the packed replay page and adds lap, result and points data.
Usage: python build_concept.py <replay.html> <raw_race_dir> <stats_year_dir> <event> <previous_event> <out.html>"""
import json, os, re, sys
replay, raw, stats, ev, prev, out = sys.argv[1:]
page = open(replay, encoding="utf8").read()
m = re.search(r'const M=(\{.*?\}),D="([^"]+)"', page, re.S)
no = lambda v: v is None or v == "None" or v != v
L = json.load(open(f"{raw}/session_laptimes.json"))
laps = {}
for i, d in enumerate(L["drv"]):
    g = lambda k: None if no(L[k][i]) else L[k][i]
    laps.setdefault(d, []).append([int(L["lap"][i]), g("time"), str(L["status"][i]), int(not no(L["pin"][i])), int(not no(L["pout"][i])), g("compound"), g("life"), g("sesT")])
for v in laps.values():
    v.sort(key=lambda r: r[0])
load = lambda e, f: json.load(open(f"{stats}/{e}/{f}.json"))["MRData"]
res = [[r["Driver"]["code"], int(r["position"]), r.get("Time", {}).get("time", r["status"]), int(float(r["points"])), int(r["grid"]), int(r["laps"])]
       for r in load(ev, "results")["RaceTable"]["Races"][0]["Results"]]
def points(e, f, key, name):
    return {name(r): [int(r["position"]), float(r["points"])] for r in load(e, f)["StandingsTable"]["StandingsLists"][0][key] if "position" in r}
dn, tn = (lambda r: r["Driver"]["code"]), (lambda r: r["Constructor"]["name"])
X = {"laps": laps, "res": res,
     "drv": [points(prev, "driverPoints", "DriverStandings", dn), points(ev, "driverPoints", "DriverStandings", dn)],
     "team": [points(prev, "teamPoints", "ConstructorStandings", tn), points(ev, "teamPoints", "ConstructorStandings", tn)]}
t = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "template.html"), encoding="utf8").read()
t = t.replace("__META__", m[1]).replace("__DATA__", m[2]).replace("__EXTRA__", json.dumps(X, separators=(",", ":")))
open(out, "w", encoding="utf8").write(t)
print({k: v for k, v in X["team"][0].items() if v[0] < 5}, {k: v for k, v in X["team"][1].items() if v[0] < 5}, len(t) // 1000, "KB")
