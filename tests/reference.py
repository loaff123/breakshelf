"""Independent small-instance oracle. Run from the repository root with Python 3."""
import json
import math
import random
import subprocess
from copy import deepcopy
from itertools import combinations_with_replacement

SEED = 714829
EPS = 1e-10
TOL = 1e-5


def rays(data):
    """Travel time at offset x is a*h1 + b*h2 + s*x for each ray."""
    u, v, w = data["speeds"]

    def delay(slow, fast):
        angle = math.asin(slow / fast)
        return 2000 * math.cos(angle) / slow

    return [(0, 0, 1000 / u), (delay(u, v), 0, 1000 / v),
            (delay(u, w), delay(v, w), 1000 / w)]


def times(lines, h, x):
    return [a*h[0] + b*h[1] + s*x for a, b, s in lines]


def clip(poly, a, b, k):
    """Closed half-plane a*h1 + b*h2 <= k. Keep segments and points."""
    out = []
    for p, q in zip(poly, poly[1:] + poly[:1]):
        f = a*p[0] + b*p[1] - k
        g = a*q[0] + b*q[1] - k
        if f <= EPS:
            out.append(p)
        if min(f, g) < -EPS and max(f, g) > EPS:
            out.append(tuple(u + (v-u)*f/(f-g) for u, v in zip(p, q)))
    return out


def enumerate_cells(data, lines, extra=0):
    # Slopes decrease strictly. Every lower envelope admits a D* M* F*
    # assignment in offset order, including ties and skipped branches.
    left, right = data["h1"]
    low, high = data["h2"]
    rectangle = [(left, low), (right, low), (right, high), (left, high)]
    picks = data["picks"]
    for i, j in combinations_with_replacement(range(len(picks)+1), 2):
        poly = rectangle
        for n, (x, lo, hi) in enumerate(picks):
            a, b, s = lines[0 if n < i else 1 if n < j else 2]
            poly = clip(poly, a, b, hi + extra - s*x)
            poly = clip(poly, -a, -b, s*x - lo + extra)
            for c, d, t in lines:
                poly = clip(poly, a-c, b-d, (t-s)*x)
            if not poly:
                break
        if poly:
            yield poly


def window(lines, h, margin):
    direct, middle, deep = times(lines, h, 0)
    d, m, f = [ray[2] for ray in lines]
    return (middle-direct+margin)/(d-m), (deep-middle-margin)/(m-f)


def detection(lines, cells, margin):
    # Project each convex piece after clipping to nonempty windows.
    def gap(h):
        start, end = window(lines, h, margin)
        return start-end

    g = gap((0, 0))
    intervals = []
    starts, ends = [], []
    for poly in cells:
        for h in poly:
            start, end = window(lines, h, margin)
            starts.append(start)
            ends.append(end)
        visible = clip(poly, gap((1, 0))-g, gap((0, 1))-g, -g)
        if visible:
            a, b = zip(*(window(lines, h, margin) for h in visible))
            intervals.append([min(a), max(b)])
    merged = []
    for a, b in sorted(intervals):
        if merged and a <= merged[-1][1] + EPS:
            merged[-1][1] = max(b, merged[-1][1])
        else:
            merged.append([a, b])
    common = [max(starts), min(ends)] if max(starts) <= min(ends)+EPS else None
    return merged, common


def best_offset(lines, models):
    # The two worst-case competing leads are increasing and decreasing.
    # Find their crossing numerically, independently of the closed form.
    def leads(x):
        values = [times(lines, h, x) for h in models]
        return min(d-m for d, m, f in values), min(f-m for d, m, f in values)

    lo, hi = 0, 1
    while (pair := leads(hi))[0] < pair[1]:
        hi *= 2
    for _ in range(60):
        x = (lo+hi)/2
        a, b = leads(x)
        if a < b:
            lo = x
        else:
            hi = x
    return x, min(a, b)


def station_gain(lines, h, x):
    direct, middle, deep = times(lines, h, x)
    return min(direct, deep)-middle


def attained_pair(lines, cells, offsets):
    # At ordered offsets D1-M1 <= D2-M2 and F1-M1 >= F2-M2.
    # Thus the winning station switches only at D1-M1 = F2-M2.
    # On either side the winning lead is concave, so test all original
    # vertices and edge intersections with this switching line.
    x1, x2 = offsets

    def difference(h):
        d1, m1, _ = times(lines, h, x1)
        _, m2, f2 = times(lines, h, x2)
        return (d1-m1)-(f2-m2)

    candidates = []
    for poly in cells:
        for p, q in zip(poly, poly[1:]+poly[:1]):
            candidates.append(p)
            a, b = difference(p), difference(q)
            if min(a, b) < 0 < max(a, b):
                candidates.append(tuple(u+(v-u)*a/(a-b) for u, v in zip(p, q)))
    return min(max(station_gain(lines, h, x) for x in offsets) for h in candidates)


def can_hit_twice(lines, cells, margin):
    # Greedy interval stabbing. The earliest right endpoint is always a
    # valid replacement for the leftmost station of a feasible pair.
    windows = [window(lines, h, margin) for poly in cells for h in poly]
    if any(max(0, left) > right+EPS for left, right in windows):
        return False
    first = min(right for left, right in windows)
    second = max(left for left, right in windows)
    if second <= first+EPS:
        return True
    # Of the unhit windows (left > first), the latest left endpoint is
    # the best candidate for station two. Include the limit left = first
    # only on polygons having points strictly on the unhit side.
    zero = window(lines, (0, 0), margin)[0]
    slope = window(lines, (1, 0), margin)[0]-zero
    for poly in cells:
        if any(window(lines, h, margin)[0] > first+EPS for h in poly):
            remaining = clip(poly, -slope, 0, zero-first)
            if any(window(lines, h, margin)[1] < second-EPS for h in remaining):
                return False
    return True


def contains(poly, h):
    # Convex polygon in either orientation, with degenerate cases allowed.
    for value, axis in zip(h, zip(*poly)):
        if not min(axis)-TOL <= value <= max(axis)+TOL:
            return False
    signs = set()
    for (x, y), (u, v) in zip(poly, poly[1:] + poly[:1]):
        cross = (u-x)*(h[1]-y) - (v-y)*(h[0]-x)
        if abs(cross) > TOL * math.hypot(u-x, v-y):
            signs.add(cross > 0)
    return len(signs) <= 1


def probes(poly):
    yield from poly
    for p, q in zip(poly, poly[1:] + poly[:1]):
        yield tuple((x+y)/2 for x, y in zip(p, q))
    yield tuple(sum(axis)/len(poly) for axis in zip(*poly))


def compare(data, result):
    errors = []

    def check(label, got, expected):
        if expected is None:
            assert got is None, (label, got, expected)
        elif isinstance(expected, (list, tuple)):
            assert isinstance(got, list) and len(got) == len(expected), (label, got, expected)
            for actual, target in zip(got, expected):
                check(label, actual, target)
        else:
            assert type(got) in (int, float) and abs(expected-got) <= TOL, (label, got, expected)
            errors.append(abs(expected-got))

    lines = rays(data)
    cells = list(enumerate_cells(data, lines))
    assert result["input"] == data
    assert result["feasible"] is bool(cells)
    assert bool(result["cells"]) == bool(cells)
    assert len(result["possible"]) <= 1, "disconnected windows"
    slack = result["slack"]
    if not cells:
        assert result["cells"] == result["possible"] == []
        for key in ("low", "high", "ranges", "robust", "guaranteed", "pair"):
            check(key, result[key], None)
        assert 0 < slack < math.inf
        assert next(enumerate_cells(data, lines, slack+TOL), None), "slack too low"
        assert not next(enumerate_cells(data, lines, max(0, slack-TOL)), None), "slack too high"
        return 0
    assert slack == 0

    def valid(h):
        assert len(h) == 2
        for z, name in zip(h, ("h1", "h2")):
            lo, hi = data[name]
            assert lo-TOL <= z <= hi+TOL, ("thickness", h)
        for x, lo, hi in data["picks"]:
            t = min(times(lines, h, x))
            assert lo-TOL <= t <= hi+TOL, ("arrival", h, x, lo, t, hi)

    for poly in result["cells"]:
        assert poly
        for h in probes(poly):
            valid(h)
        # A concave first-arrival time can breach a cap between vertices.
        # Intersect each cell with the region where all rays are too late.
        for x, _, hi in data["picks"]:
            late = poly
            for a, b, slope in lines:
                late = clip(late, -a, -b, slope*x-hi-TOL)
            assert not late, ("late interior", x, late)
    for poly in cells:
        for h in probes(poly):
            assert any(contains(p, h) for p in result["cells"]), ("missing model", h)

    points = set(h for poly in cells for h in poly)
    for name, values in zip(("h1", "h2", "depth"), zip(*[(x, y, x+y) for x, y in points])):
        check(name, result["ranges"][name], (min(values), max(values)))
    peaks = [best_offset(lines, [h])[1] for h in points]
    for key, target in (("low", min(peaks)), ("high", max(peaks))):
        witness = result[key]
        valid(witness["model"])
        x, lead = best_offset(lines, [witness["model"]])
        check(key+" offset", witness["offset"], x)
        check(key+" lead", witness["lead"], lead)
        check(key+" extremum", lead, target)
    x, lead = best_offset(lines, points)
    check("robust offset", result["robust"]["offset"], x)
    check("robust lead", result["robust"]["lead"], lead)
    pair = result["pair"]
    x1, x2 = pair["offsets"]
    assert 0 <= x1 <= x2 < math.inf
    check("pair attained", pair["lead"], attained_pair(lines, cells, pair["offsets"]))
    assert not can_hit_twice(lines, cells, pair["lead"]+TOL), ("suboptimal pair", pair)
    assert can_hit_twice(lines, cells, pair["lead"]-TOL), ("unreachable pair", pair)
    # Check the published thickness cut as a certificate, including both
    # stations on the shared boundary. Concavity makes vertex checks enough.
    cut = pair["cut"]
    h1 = [h[0] for h in points]
    assert min(h1)-TOL <= cut <= max(h1)+TOL
    for sign, station in ((1, x1), (-1, x2)):
        group = [h for poly in cells for h in clip(poly, sign, 0, sign*cut)]
        assert group and all(station_gain(lines, h, station) >= pair["lead"]-TOL
                             for h in group), ("invalid cut", pair)
    possible, guaranteed = detection(lines, cells, data["margin"])
    check("possible", result["possible"], possible)
    check("guaranteed", result["guaranteed"], guaranteed)
    return max(errors)


def boundaries():
    base = dict(speeds=[500, 1000, 2000], h1=[1, 5], h2=[4, 10], margin=1,
                picks=[[0, 0, 0]])
    yield base
    yield dict(base, picks=[[0, 2, 2]])
    # Singleton model exactly attaining the required margin at one offset.
    x, peak = best_offset(rays(base), [(1, 10)])
    yield dict(base, h1=[1, 1], h2=[10, 10], margin=peak, picks=[[x, 0, 100]])
    # Make all branches equal by intersecting D and M, then solving for h2.
    direct, middle, deep = rays(base)
    x = middle[0]*3/(direct[2]-middle[2])
    t = direct[2]*x
    h2 = (t-deep[2]*x-3*deep[0])/deep[1]
    yield dict(base, h1=[3, 3], h2=[h2, h2], picks=[[x, t, t]])
    yield dict(base, speeds=[9980, 9990, 10000], margin=0.001, picks=[[5000, 0, 510]])
    yield dict(base, picks=[[0, 60000, 60000]])
    yield dict(base, picks=[[0, 60000, 60000]], margin=100)


def seeded_cases():
    rng = random.Random(SEED)
    for i in range(300):
        u = rng.randint(280, 1050)
        v = u + rng.randint(90, 1600)
        w = v + rng.randint(100, 2300)
        model = [rng.uniform(1, 18), rng.uniform(1, 30)]
        data = dict(speeds=[u, v, w], margin=rng.choice([0.001, 0.5, 2, 10, 100]),
                    h1=[0.1, 19], h2=[0.1, 31], picks=[])
        if i % 10 in (0, 1):
            data["h1"] = [model[0]]*2
        if i % 10 in (0, 2):
            data["h2"] = [model[1]]*2
        lines = rays(data)
        offsets = sorted(rng.sample(range(1, 221), rng.randint(1, 8)))
        width = [0, 1e-6, 0.1, 1, 5, 15][i % 6]
        for x in offsets:
            t = min(times(lines, model, x))
            lo, hi = t - rng.random()*width, t + rng.random()*width
            if i % 4 == 3 and x == offsets[-1]:
                lo += 12
                hi += 12
            data["picks"].append([x, max(0, lo), hi])
        yield data


def negative_controls(data, result, split, split_result):
    missing = deepcopy(result)
    missing["cells"] = [[result["low"]["model"]]]
    altered = deepcopy(result)
    # The replacement is internally consistent and fits every pick, but
    # fails the global minimum requirement.
    altered["low"] = altered["high"]
    suboptimal = deepcopy(split_result)
    robust = suboptimal["robust"]
    suboptimal["pair"].update(offsets=[robust["offset"]]*2, lead=robust["lead"])
    rejected = []
    for case, bad, reason in [(data, missing, "missing model"),
                              (data, altered, "low extremum"),
                              (split, suboptimal, "suboptimal pair")]:
        try:
            compare(case, bad)
        except AssertionError as exc:
            assert exc.args[0][0] == reason, exc
            rejected.append(reason)
        else:
            raise AssertionError("accepted bad report: " + reason)
    return rejected


def main():
    if not __debug__:
        raise RuntimeError("Run Python without -O to enable validation")
    seeded = list(seeded_cases())
    split = json.loads(subprocess.check_output([
        "node", "--input-type=module", "-e",
        "import {split} from './examples.mjs'; console.log(JSON.stringify(split))"
    ], text=True))
    inputs = list(boundaries()) + seeded + [split]
    output = subprocess.check_output(["node", "cli.mjs", "--batch"],
                                     input=json.dumps(inputs), text=True)
    results = json.loads(output)
    assert len(inputs) == len(results)
    worst = 0
    for i, (data, result) in enumerate(zip(inputs, results)):
        try:
            worst = max(worst, compare(data, result))
        except Exception as exc:
            raise AssertionError(f"case {i}: {json.dumps(data)}") from exc
    assert results[-1]["robust"]["lead"] < split["margin"] < results[-1]["pair"]["lead"]
    fixed = sum(r["feasible"] and d["h1"][0] == d["h1"][1] and d["h2"][0] == d["h2"][1]
                for d, r in zip(inputs, results))
    print(json.dumps(dict(seed=SEED, cases=len(inputs), seeded=len(seeded),
                          infeasible=sum(not r["feasible"] for r in results),
                          fixedFeasibleModels=fixed,
                          multipleCells=sum(len(r["cells"]) > 1 for r in results),
                          possible=sum(bool(r["possible"]) for r in results),
                          guaranteed=sum(bool(r["guaranteed"]) for r in results),
                          pairImproves=sum(r["feasible"] and r["pair"]["lead"] >
                                           r["robust"]["lead"]+TOL for r in results),
                          pairBracketRadius=TOL,
                          exactBands=sum(all(a == b for x, a, b in d["picks"]) for d in inputs),
                          maxAbsErrorExcludingSlack=worst, slackBracketRadius=TOL,
                          rejectedControls=negative_controls(inputs[0], results[0], split, results[-1]))))


if __name__ == "__main__":
    main()
