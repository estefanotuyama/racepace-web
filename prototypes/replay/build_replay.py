"""Turn one session of per-lap telemetry JSON (TracingInsights layout, flattened as DRV__LAP_tel.json)
into a single self-contained replay page. Usage: python build_replay.py <raw_dir> <out.html>"""
import base64, bisect, glob, gzip, json, math, os, struct, sys
from array import array

HZ = 4
raw, out = sys.argv[1], sys.argv[2]
here = os.path.dirname(os.path.abspath(__file__))
load = lambda n: json.load(open(os.path.join(raw, n), encoding="utf8"))
num = lambda v: isinstance(v, (int, float)) and v == v

info, laps = load("session_info.json"), load("session_laptimes.json")
drivers = {d["driver"]: d for d in load("drivers.json")["drivers"]}
by = {}
for i, drv in enumerate(laps["drv"]):
    by.setdefault(drv, []).append({k: laps[k][i] for k in laps})
for v in by.values():
    v.sort(key=lambda r: r["lap"])

# Reference line = the fastest clean lap of the race, resampled evenly by distance.
best = min((r for v in by.values() for r in v if num(r["time"]) and r["iacc"] is True), key=lambda r: r["time"])
t = load(f'{best["drv"]}__{int(best["lap"])}_tel.json')["tel"]
pts, dist = list(zip(t["x"], t["y"])), t["distance"]
lap_len = dist[-1]
N, ref = 1200, []
for k in range(N):
    d = dist[0] + (dist[-1] - dist[0]) * k / N
    j = min(max(bisect.bisect_right(dist, d), 1), len(dist) - 1)
    f = (d - dist[j - 1]) / ((dist[j] - dist[j - 1]) or 1)
    ref.append(tuple(pts[j - 1][c] + f * (pts[j][c] - pts[j - 1][c]) for c in (0, 1)))

def project(x, y, hint):
    """Fraction of the lap at (x, y). Searches near the car's own distance so nearby track sections don't steal it."""
    w = N // 12
    c = int(hint * N)
    b = min(range(c - w, c + w), key=lambda k: (ref[k % N][0] - x) ** 2 + (ref[k % N][1] - y) ** 2)
    return b / N

t0 = min(r["lST"] for v in by.values() for r in v)
t1 = max(r["sesT"] for v in by.values() for r in v if num(r["sesT"]))
frames = int((t1 - t0) * HZ) + 1
cars, blobs, joins, missing = [], [], [], 0
for drv, rows in by.items():
    T, X, Y, P, V, TH, G = [], [], [], [], [], [], []
    for r in rows:
        try:
            tel = load(f'{drv}__{int(r["lap"])}_tel.json')["tel"]
        except FileNotFoundError:
            missing += 1
            continue
        first = True
        for i in range(len(tel["time"])):
            if not (num(tel["time"][i]) and num(tel["x"][i]) and num(tel["y"][i])):
                continue
            ts = r["lST"] - t0 + tel["time"][i]
            if T and ts <= T[-1]:
                continue
            if first and T:
                joins.append(math.dist((X[-1], Y[-1]), (tel["x"][i], tel["y"][i])) / 10)
            first = False
            T.append(ts); X.append(tel["x"][i]); Y.append(tel["y"][i])
            # Not rel_distance: it always runs 0..1, so it is wrong on a lap the car never finished.
            P.append(int(r["lap"]) - 1 + project(X[-1], Y[-1], min(max(tel["distance"][i] / lap_len, 0), 1)))
            V.append(tel["speed"][i]); TH.append(tel["throttle"][i])
            G.append(int(tel["gear"][i] or 0) | (16 if tel["brake"][i] else 0))
    n = int(T[-1] * HZ) + 1
    chans = [array("h"), array("h"), array("i"), array("H"), array("B"), array("B")]
    j = 0
    for k in range(n):
        s = k / HZ
        while j < len(T) - 2 and T[j + 1] <= s:
            j += 1
        a, b = j, min(j + 1, len(T) - 1)
        f = min(max((s - T[a]) / ((T[b] - T[a]) or 1), 0), 1)
        mix = lambda A: A[a] + f * (A[b] - A[a])
        for c, v in zip(chans, (mix(X), mix(Y), mix(P) * 1e5, mix(V), min(max(mix(TH), 0), 100), G[a])):
            c.append(int(round(v)))
    # Store differences: neighbouring samples are close, so this compresses far better.
    for c in chans[:4]:
        for k in range(len(c) - 1, 0, -1):
            d = c[k] - c[k - 1]
            c[k] = d & 0xFFFF if c.typecode == "H" else d
    blobs.append(b"".join(c.tobytes() for c in chans))
    d = drivers[drv]
    cars.append({"c": drv, "n": f'{d["fn"]} {d["ln"]}', "t": d["team"], "col": "#" + d["tc"], "f": n,
                 "stints": [[int(r["lap"]), (r["compound"] or "?")[0]] for r in rows], "laps": len(rows),
                 "lapT": [r["time"] if num(r["time"]) else None for r in rows],
                 "pos": [int(r["pos"]) if num(r["pos"]) else None for r in rows],
                 "lapEnd": [round(r["sesT"] - t0, 2) if num(r["sesT"]) else None for r in rows]})
co = load("corners.json")
ts = info["track_status"]
meta = {"title": info["session_info"]["Meeting"]["Name"], "year": 2026, "hz": HZ, "frames": frames, "laps": info["total_laps"],
        "ref": [[round(a), round(b)] for a, b in ref], "rot": co.get("Rotation", 0) if not isinstance(co.get("Rotation"), list) else co["Rotation"][0],
        "corners": [[c, round(x), round(y)] for c, x, y in zip(co["CornerNumber"], co["X"], co["Y"])],
        "status": [[round(a - t0, 1), s] for a, s in zip(ts["Time"], ts["Status"])], "cars": cars}
packed = gzip.compress(b"".join(blobs), 9)
page = open(os.path.join(here, "template.html"), encoding="utf8").read()
page = page.replace("__META__", json.dumps(meta, separators=(",", ":"))).replace("__DATA__", base64.b64encode(packed).decode())
open(out, "w", encoding="utf8").write(page)
json.dump(meta, open(os.path.join(raw, "_meta.json"), "w"))
joins.sort()
print(f"cars {len(cars)}, frames {frames}, race {frames/HZ/60:.1f} min, laps without telemetry {missing}")
print(f"packed positions+telemetry {len(packed)/1e6:.2f} MB (raw json {sum(os.path.getsize(p) for p in glob.glob(raw+'/*_tel.json'))/1e6:.0f} MB)")
print(f"jump between consecutive laps (m): median {joins[len(joins)//2]:.1f}, p99 {joins[int(len(joins)*.99)]:.1f}, max {joins[-1]:.1f}")
