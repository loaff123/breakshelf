# Resolving a hidden refractor

The [Lab 6 worksheet, Part II](https://serc.carleton.edu/download/files/33537/assignment_0.29316700.pdf#page=3) invites students to interpret lines on a travel-time plot. The question here is what remains ambiguous after fixing speeds and allowing bounded pick errors. Thin intermediate layers can disappear from first arrivals even with increasing velocity. See [Kearey, Brooks and Hill, chapter 5, Fig. 5.15](https://www.marineemlab.ucsd.edu/sio182/notes/Introduction_to_Geophysical_Exploration_Ch5.pdf) and [USGS Bulletin 1312-B, B15](https://pubs.usgs.gov/bul/1312b/report.pdf#page=19) for background. Whether this exercise improves classroom outcomes remains untested.

## Architecture and assumptions

The CLI and the bilingual SVG interface use the same pure JS engine. It returns convex pieces, extrema with witness models, placement guarantees and, on failure, a conflict and minimum uniform relaxation. The interface projects a click to the closest feasible piece in screen coordinates. It draws the selected model's three lines and highlights the lower envelope. JSON stores the full solution. No network solver, storage or external assets are required.

Use metres and ms. Write u and v for the thicknesses, y and Y for the bounds on v. The three slownesses a > b > f equal 1000 divided by the speeds. Snell's law gives

    c = 2 sqrt(a² − b²)    d = 2 sqrt(a² − f²)    e = 2 sqrt(b² − f²)
    q = c u               z = d u + e v          r = z − q
    D = a x               M = b x + q            F = f x + z

At offset x the first arrival is min(D,M,F). Extending head-wave lines below their critical distances does not change this minimum. The D/M intersection lies beyond M's critical distance. For F, the M/F crossover has contributions (d−c)u/(b−f) and ev/(b−f). Their coefficients exceed the corresponding critical run coefficients 2f/sqrt(a²−f²) and 2f/sqrt(b²−f²) by concavity of the square-root intercept as a function of slowness. Thus F cannot win before it exists. The lead min(D,F)−M compares extrapolated lines even where a competitor is unavailable. It is a conservative geometric separation criterion. Negative leads include hypothetical arrivals.

No dipping interfaces, low-speed reversals, gradients, anisotropy, amplitude, attenuation, source delay or instrument model. Offsets for design are continuous and nonnegative with no access, spacing or spread-length constraints. They can exceed the sampled spread. Two stations can coincide. For very narrow windows use the JSON values, since rounded labels may hide differences.

## Inversion and certificates

For each band [l,h], all three branches must reach l. Reject if even the thickest model fails any lower bound. Let U be the larger of the minimum u and all (l−bx)/c. Let W be the maximum of zero and all l−fx. In (u,z) coordinates the least pair satisfying the lower bounds is

    u₀ = max(U,(W−eY)/d)       z₀ = max(W,d u₀+ey).

Every upper test is monotone in both coordinates. A failure here rules out all models. At most two observations supply U and W and a third supplies the failed cap. Keep those rows, then discard redundant ones. The one-based conflict is inclusion-minimal and can be nonunique. For a failed lower bound one row suffices. To find extra symmetric tolerance, bisect [0,60000] ms 48 times using this linear-time feasibility test. The UI rounds up as necessary and rechecks before applying a widening.

If D exceeds h, the upper constraint is u ≤ (h−bx)/c **or** z ≤ h−fx. Sort the u thresholds. As u increases, activate each new z cap just after its threshold. The minimum active cap is a descending staircase. Clip each slab to the bounds

    max(z₀,d u+ey) ≤ z ≤ min(active cap,d u+eY).

Keep both endpoints in each piece. At a step the previous piece preserves the vertical segment allowed by equality. Mapping back to (u,v) gives at most n+1 polygons including lines or points. Sort and sweep costs O(n log n) time and O(n) space. A rectangular prior and fixed slopes are essential. Use binary64, a 1e−10 ms comparison tolerance and deduplication at 1e−12 m. Nearly tied boundaries are numerical, without interval arithmetic certification.

## Windows and receiver design

Let A=a−b, B=b−f, α=A/(A+B), β=1−α. A model's lead is the lower of Ax−q and r−Bx. Its peak at x=z/(A+B) equals αz−q. All model extrema in the report follow from linear functions on polygon vertices. Depth is optimized as u+v jointly.

At margin m the window is [L,R]=[(q+m)/A,(r−m)/B] if the peak reaches m. Clip each polygon by that peak condition, then project the convex set of models and valid offsets onto x. Union the projected intervals for possible offsets. A common window requires max L ≤ min R. The single-station worst-case tent uses max q and min r, potentially from different models.

**Why no separated windows?** The lower z frontier is continuous and nondecreasing. Once the staircase falls below it, feasibility cannot return, so u spans one interval. On its upper frontier the peak decreases even along the rising box edge, since αd < c by squaring, and steps only reduce it. Thus visible u form a prefix. For each such u all nonempty windows share L(u), which varies continuously. Their union is connected. This rules out a proposed disconnected test under these assumptions.

**Two receivers.** Maximize the minimum over models of the better of two leads. For each u the hardest v is on the lower frontier. There r(u)=max(z₀,d u+ey)−cu is V-shaped, with minimum at t=(z₀−ey)/d clamped to the feasible interval [u₀,H]. At a target lead, an interval reached by the later station also contains the earlier station if L is at or before that earlier station. L increases with u. Any successful pair therefore induces a cut into a prefix and suffix, each covered by one station. Continuity along the lower frontier allows a shared endpoint. An empty group reduces to one receiver.

A cut before t leaves both limiting extremes in the suffix and cannot improve on one receiver. For cut w ≥ t the groups' optimal worst leads are αr(t)−βcw and αr(w)−βcH. The first decreases and the second increases. Equating them gives

    w = t + (H−t) Bc / (Bc + A(d−c))
    x₁ = (cw+r(t))/(A+B)      x₂ = (cH+r(w))/(A+B).

The returned cut is in metres of upper thickness. The two-receiver synthetic example improves the worst lead from −0.6000 to 1.3834 ms. On the teaching data the optimum repeats the single station. In the sparse example even two stations cannot force a positive lead.

## Evidence and failure modes

* [Input](lab.json) uses eight numerical pairs from the worksheet above, without reproducing the worksheet or assuming field provenance. Assumed speeds are 700, 2016, 6100 m/s, priors [5,20] and [10,50] m and bands ±0.15 ms. The [fit](evidence/lab.json) gives 11.5725–11.6700 m and 30.6463–31.2184 m respectively. Of 27 combinations of independent −1%, 0, +1% speed changes, nine fit. Their combined depth hull is 42.0975–42.9572 m. Removing one pick at a time at nominal speeds widens depth most at 110 m, by 0.0420 m. [Sensitivity](evidence/study.json) covers discrete scenarios only. No probabilities or blind validation are implied.
* [Independent Python comparison](evidence/oracle.json) enumerates ordered branch assignments and clips half-planes directly. It checks overlap with model probes, extrema, windows and witnesses, brackets slack and tests two-station optimality by greedy interval stabbing. Across 308 cases including 300 seeded, 53 were incompatible. Largest directly compared absolute discrepancy was 3.42e−11 in the reported units. Slack and pair decision brackets used ±1e−5 ms. Removing a solution, changing an extremum and duplicating a suboptimal station each failed checks.
* [Ray checks](evidence/core.json) use physical oblique legs and critical distances for 24000 comparisons, worst discrepancy 9.095e−13 ms. All 1000 altered spreads were infeasible. Tests also cover a necessary three-row conflict and six report mutations. [A failed boundary case](evidence/boundary.json) used to pass feasibility yet return no cells because the sweep compared a converted distance to a time tolerance. It now keeps the single point [1,1]. A stale model after correcting an invalid edit and negative SVG widths during hidden layouts also have browser regression tests.
* [CPU comparison](evidence/bench.json) runs both methods on the same 304 cards, in one Node process, alternating order over six passes. The 51×51 grid caches ray terms and stops on first failure. It estimates depth alone. The continuous method constructs full reports. For 100 known-feasible synthetic spreads at each half-width 0.01, 0.2 and 2 ms the grid misses 88, 58 and 0. Continuous misses zero. The grid also misses the teaching case. This compares one finite grid resolution, with no claim against adaptive inversion or tomography. Times vary substantially with warm-up. Seven 4096-pick sweeps with 4097 pieces took a median 50.15 ms. Peak process RSS including comparison was 87.14 MiB rounded up. The stress test measures computation, excluding rendering.
* Tested on Linux with Node 24.22.3 and Python 3.12.14. Seeds and exact timings are in the evidence files. [Browser checks](evidence/browser.txt) use Chromium viewport emulation, keyboard input, axe, reloads, downloaded report replay and asset comparison. Automated checks cannot establish full accessibility or physical phone compatibility. Strict replay across different JS engines may flag rounding differences. Playwright and its core are Apache-2.0, axe-core MPL-2.0 and optional macOS fsevents MIT. All are development-only. The published site includes no third-party libraries.
