"""Rebuild car motion along the surveyed 3D line and write the scenes the viewer plays.
Positions in the feed are snapped to one line, so distance along it is measured and sideways position is not.
Usage: python build_scenes.py <scratch_dir> <out.json>"""
import bisect, json, math, statistics as st, sys
root, out = sys.argv[1:]
no = lambda v: v in (None, "None")

def gauss(v, sig, step, wrap=True):
    r = int(3 * sig / step); w = [math.exp(-.5 * (k * step / sig) ** 2) for k in range(-r, r + 1)]; n = len(v); o = []
    for i in range(n):
        o.append(sum(a * v[(i + k) % n if wrap else min(max(i + k, 0), n - 1)] for a, k in zip(w, range(-r, r + 1))) / sum(w))
    return o

class Track:
    def __init__(s, name):
        raw = json.load(open(f"{root}/pov/{name}_line.json")); s.n = len(raw); step = 2
        s.x, s.y = (gauss([p[i] for p in raw], 5, step) for i in (0, 1)); s.z = gauss([p[2] for p in raw], 10, step)
        ok = [abs(p[3]) < 8 for p in raw]
        s.off = gauss([p[3] if k else 0 for p, k in zip(raw, ok)], 14, step)
        s.wl, s.wr = (gauss([p[i] if k else 6.5 for p, k in zip(raw, ok)], 14, step) for i in (5, 4))
        s.c = [0]
        for i in range(s.n): j = (i + 1) % s.n; s.c.append(s.c[-1] + math.hypot(s.x[j] - s.x[i], s.y[j] - s.y[i]))
        s.L = s.c[-1]
    def proj(s, x, y, hint):
        i0 = bisect.bisect_right(s.c, (hint % 1) * s.L); best = (9e9, 0)
        for k in range(i0 - 110, i0 + 110):
            i, j = k % s.n, (k + 1) % s.n; dx, dy = s.x[j] - s.x[i], s.y[j] - s.y[i]; n = dx * dx + dy * dy
            u = max(0, min(1, ((x - s.x[i]) * dx + (y - s.y[i]) * dy) / n)); d = math.hypot(x - s.x[i] - u * dx, y - s.y[i] - u * dy)
            if d < best[0]: best = (d, s.c[i] + u * math.sqrt(n))
        return best

def raw_motion(tr, tel):
    """Along-track distance from speed, corrected by a smoothed difference to the position samples."""
    T, V = tel["time"], [v / 3.6 for v in tel["speed"]]; D = [0]
    for i in range(1, len(T)): D.append(D[-1] + (V[i] + V[i - 1]) / 2 * (T[i] - T[i - 1]))
    first, res = None, []
    for i in range(len(T)):
        d, a = tr.proj(tel["x"][i] / 10, tel["y"][i] / 10, (tel["distance"][i] / tel["distance"][-1]) + tr.s0 / tr.L)
        if d > 1.2: continue
        r = (a - tr.s0 - D[i] + tr.L / 2) % tr.L - tr.L / 2
        res.append((T[i], r))
    ts = [r[0] for r in res]; S = []
    for t, d in zip(T, D):
        i, j = bisect.bisect_left(ts, t - 4), bisect.bisect_right(ts, t + 4); w = [math.exp(-.5 * ((ts[k] - t) / 1.4) ** 2) for k in range(i, j)]
        S.append(d + (sum(a * res[k][1] for a, k in zip(w, range(i, j))) / sum(w) if w else 0))
    return T, S

def interp(T, S, t):
    j = min(max(bisect.bisect(T, t), 1), len(T) - 1); return S[j - 1] + (t - T[j - 1]) / ((T[j] - T[j - 1]) or 1) * (S[j] - S[j - 1])
def anchor(T, S, pts):
    """Shift the motion so it crosses timing lines at the officially timed moment."""
    e = [(t, s - interp(T, S, t)) for t, s in pts]; o = []
    for t, s in zip(T, S):
        k = min(max(bisect.bisect([a for a, _ in e], t), 1), len(e) - 1); (a, x), (b, y) = e[k - 1], e[k]
        o.append(s + x + (y - x) * min(max((t - a) / (b - a), 0), 1))
    for i in range(1, len(o)): o[i] = max(o[i], o[i - 1])
    return o

def table(path):
    d = json.load(open(path)); return {(d["drv"][i], int(d["lap"][i])): {k: d[k][i] for k in d} for i in range(len(d["drv"]))}
def sample(tel, T, S, t0, hz, n):
    cols = {"s": [], "v": [], "th": [], "br": [], "g": []}
    for k in range(n):
        t = t0 + k / hz; cols["s"].append(round(interp(T, S, t), 2)); cols["v"].append(round(interp(T, tel["speed"], t))); cols["th"].append(round(min(100, interp(T, tel["throttle"], t))))
        j = min(max(bisect.bisect(T, t) - 1, 0), len(T) - 1); cols["br"].append(int(bool(tel["brake"][j]))); cols["g"].append(int(tel["gear"][j]))
    return cols

HZ, scenes = 10, []
def track_json(tr):
    return {"L": round(tr.L, 1), "p": [[round(tr.x[i], 2), round(tr.y[i], 2), round(tr.z[i], 2), round(tr.off[i], 2), round(tr.wl[i], 2), round(tr.wr[i], 2)] for i in range(0, tr.n, 2)]}

def corners(tr, path):
    c = json.load(open(path)); return [[n, round(tr.proj(x / 10, y / 10, d / tr.L)[1], 0)] for n, x, y, d in zip(c["CornerNumber"], c["X"], c["Y"], [min((math.hypot(x / 10 - tr.x[i], y / 10 - tr.y[i]), tr.c[i]) for i in range(0, tr.n, 3))[1] for x, y in zip(c["X"], c["Y"])])]

def lines(tr, laps):
    """Where the timing lines are: median position of every car when it was timed there."""
    tr.s0 = 0; ends = []
    for tel, _ in laps:
        for i in (0, -1): ends.append(tr.proj(tel["x"][i] / 10, tel["y"][i] / 10, 0)[1])
    ends = [(e + tr.L / 2) % tr.L - tr.L / 2 for e in ends]; tr.s0 = st.median(ends) % tr.L
    m = [(tel, r, *raw_motion(tr, tel)) for tel, r in laps]; pos = {}; err = []
    m = [(tel, r, T, anchor(T, S, [(0, 0), (r["time"], tr.L)])) for tel, r, T, S in m]
    for k, base in (("s1", 0), ("s2", 1)):
        t = lambda r: r["s1"] + (r["s2"] if base else 0)
        q = [(interp(T, S, t(r)), interp(T, tel["speed"], t(r)) / 3.6) for tel, r, T, S in m]; pos[k] = st.median(a for a, _ in q); err += [(a - pos[k]) / v for a, v in q]
    e = sorted(abs(x) for x in err); print(f"  held-out check at sector lines: median {st.median(e):.3f} s, worst {e[-1]:.3f} s over {len(e)} crossings")
    return m, pos

# Scene 1: Spa 2026 qualifying, pole against second
tr = Track("spa"); tab = table(f"{root}/pov/Belgian Grand Prix__Qualifying__session_laptimes.json")
want = [("ANT", 14), ("VER", 11), ("NOR", 8), ("RUS", 17), ("LEC", 14), ("HAM", 14)]
laps = [(json.load(open(f"{root}/pov/Belgian Grand Prix__Qualifying__{d}__{l}_tel.json"))["tel"], tab[(d, l)]) for d, l in want]
print("Spa"); m, pos = lines(tr, laps); cars = []
for (d, l), (tel, r, T, S) in list(zip(want, m))[:2]:
    S = anchor(T, S, [(0, 0), (r["s1"], pos["s1"]), (r["s1"] + r["s2"], pos["s2"]), (r["time"], tr.L)])
    cars.append({"c": d, "time": r["time"], "sect": [r["s1"], r["s2"], r["s3"]], **sample(tel, T, S, 0, HZ, int(r["time"] * HZ) + 2)})
cars[0].update(n="Antonelli", t="Mercedes", col="#27F4D2"); cars[1].update(n="Verstappen", t="Red Bull", col="#4781D7")
scenes.append({"id": "spa", "title": "Spa 2026, pole lap", "kind": "ghost", "s0": round(tr.s0, 1), "hz": HZ, "track": track_json(tr), "corners": corners(tr, f"{root}/pov/Belgian Grand Prix__Qualifying__corners.json"), "cars": cars, "marks": [pos["s1"], pos["s2"]]})

# Scene 2: Abu Dhabi 2026, Verstappen passes Piastri on lap 57
tr = Track("yas"); tab = table(f"{root}/race/session_laptimes.json"); load = lambda d, l: json.load(open(f"{root}/race/{d}__{l}_tel.json"))["tel"]
clean = [(d, l) for d in ("VER", "PIA", "ANT", "RUS", "HAM", "NOR") for l in range(42, 57, 3) if tab[(d, l)]["status"] == "1" and not no(tab[(d, l)]["s1"])]
print("Abu Dhabi"); _, pos = lines(tr, [(load(*k), tab[k]) for k in clean]); cars = []; T0 = tab[("VER", 57)]["lST"]; n = 34; a0 = 36
for d in ("VER", "PIA", "ANT", "NOR", "RUS"):
    r = tab[(d, 57)]; tel = load(d, 57); T, S = raw_motion(tr, tel)
    S = anchor(T, S, [(0, 0), (r["s1"], pos["s1"]), (r["s1"] + r["s2"], pos["s2"]), (r["time"], tr.L)])
    cars.append({"c": d, **sample(tel, T, S, T0 - r["lST"] + a0, HZ, n * HZ + 1)})
info = {"VER": ("Verstappen", "Red Bull", "#4781D7"), "PIA": ("Piastri", "McLaren", "#F47600"), "ANT": ("Antonelli", "Mercedes", "#27F4D2"), "NOR": ("Norris", "McLaren", "#F47600"), "RUS": ("Russell", "Mercedes", "#27F4D2")}
for c in cars: c["n"], c["t"], c["col"] = info[c["c"]]
scenes.append({"id": "yas", "title": "Abu Dhabi 2026, the pass for the win", "kind": "race", "s0": round(tr.s0, 1), "hz": HZ, "track": track_json(tr), "corners": corners(tr, f"{root}/race/corners.json"), "cars": cars, "t0": a0, "marks": [pos["s1"], pos["s2"]]})
gap = [(k / HZ, round(cars[0]["s"][k] - cars[1]["s"][k], 1), cars[0]["v"][k], cars[1]["v"][k]) for k in range(0, n * HZ, 10)]; print("  VER minus PIA in metres:", gap)
json.dump(scenes, open(out, "w"), separators=(",", ":"))
for s in scenes: print(s["id"], "track", s["track"]["L"], "m, climb", round(max(p[2] for p in s["track"]["p"]) - min(p[2] for p in s["track"]["p"]), 1), "m")
# is the line a racing line? compare its offset from the surveyed centre with the direction of each corner
for name in ("spa", "yas"):
    t = Track(name); k = 12; q = []
    for i in range(t.n):
        a, b, c = i - k, i, (i + k) % t.n; h1 = math.atan2(t.y[b] - t.y[a], t.x[b] - t.x[a]); h2 = math.atan2(t.y[c] - t.y[b], t.x[c] - t.x[b]); d = (h2 - h1 + math.pi) % (2 * math.pi) - math.pi; q.append(d / 24)
    ap = [i for i in range(t.n) if abs(q[i]) > 1 / 180 and abs(q[i]) == max(abs(q[(i + j) % t.n]) for j in range(-30, 31))]
    print(name, "corners where the line is on the inside:", sum(t.off[i] * q[i] > 0 for i in ap), "of", len(ap), "or outside", sum(t.off[i] * q[i] < 0 for i in ap))
