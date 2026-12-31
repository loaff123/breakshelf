# BreakShelf

[Open BreakShelf · 在线体验](https://loaff123.github.io/breakshelf/)

Seven first arrivals fit two very different sections. In one, the middle head wave can arrive 9.25 ms early. In the other it always loses. Which receiver offsets could tell them apart?

BreakShelf takes three fixed speeds and timing bands, keeps the whole set of compatible layer thicknesses and optimizes one or two receiver locations. You can explore fits without assigning a branch to each pick. A regular thickness grid can miss narrow solutions, including this [teaching example](lab.json).

## Try it

Run the example offline with Node 24.22.3. No install is needed.

```sh
node cli.mjs lab.json > report.json && node cli.mjs --verify report.json
```

Expect `Verified`. In [the report](evidence/lab.json), depth to the third layer spans 42.3163–42.7909 m. Every fit meets a 1 ms lead from 34.6026 to 88.9768 m under the assumed speeds. Verification recomputes the entire result from the embedded input using strict numeric equality. It checks consistency only. Keep the original input for comparison.

For the interactive version run `python3 -m http.server 8765 --bind 127.0.0.1` in the project directory and open http://127.0.0.1:8765/ in a modern browser. Calculations run locally. There is no analytics or upload. Reloading resets the example.

1. In the sparse example, switch between **Lowest peak** and **Highest peak**. Click the thickness map or use arrow keys. Home and End select the extremes. Use the second chart to inspect travel times. Raise the lead to 9.25 ms to leave just one possible offset.
2. Select the two-receiver example. Each section has a window somewhere, yet no single location works for all sections. At 29.0034 and 34.2923 m the better receiver in each section leads by at least 1.383 ms.
3. In the conflicting example inspect the 40 and 60 m picks. Widen bands by 7 ms to see the first compatible model. Widening changes the observations' tolerance and does not identify a bad instrument.
4. Use **Edit data** to paste the contents of lab.json or the `input` object from an export. **Export JSON** saves the full solution at unrounded precision. The chart selection is temporary.

## Input and checks

Use exactly five keys. The CLI also accepts stdin with `node cli.mjs -` and an array of inputs with `node cli.mjs --batch`. With no arguments it runs the sparse case.

| Key | Accepted values |
|---|---|
| speeds | Three increasing speeds in m/s, 100–10000, gaps of at least 10 |
| h1, h2 | Each a closed [min,max] thickness interval in metres within 0.1–100 |
| margin | Required lead in ms, 0.001–100 |
| picks | 1–4096 rows [offset in m, earliest ms, latest ms], strictly increasing offsets in 0–5000, ordered times in 0–60000 |

Run `sh tests/run.sh` with Node and Python 3.12, standard library only. For CPU measurements and browser tests, use system Chromium (override with CHROMIUM) and the locked development packages.

```sh
npm ci --ignore-scripts --no-audit --no-fund
BENCH=1 BROWSER=1 sh tests/run.sh
```

[Technical report](REPORT.md) · [Acceptance tests](ACCEPTANCE.md) · [Evidence](evidence/)

The calculation assumes horizontal layers, known increasing speeds and ideal first breaks. A lead over extrapolated lines is a timing criterion. It cannot predict signal strength or validate a field layout. The [SERC worksheet, p. 3](https://serc.carleton.edu/download/files/33537/assignment_0.29316700.pdf#page=3) supplies selected teaching times. Speeds, priors and tolerances are assumptions. Other examples are synthetic. Original code and documentation are under [MIT](LICENSE).

## 简体中文

同样七个初至时间能对应两种截然不同的地下结构。一种结构中，中间层折射波最多领先 9.25 毫秒。另一种结构中，它从未最先到达。BreakShelf 保留所有符合时间区间的厚度组合，求出哪些炮检距可能有效、哪些对全部模型有效，并计算一至两个检波器的最优位置。无需先给每条观测指定波型。固定网格可能漏掉狭窄的可行区域，本项目的教学案例就出现了这种情况。

用 Node 24.22.3 离线运行 `node cli.mjs lab.json > report.json && node cli.mjs --verify report.json`，成功时显示 `Verified`。在设定波速下，第三层顶面深度为 42.3163–42.7909 米，所有模型在 34.6026–88.9768 米都满足至少 1 毫秒的领先要求。校验会根据内嵌输入重新计算，原始观测仍需单独保留。

在项目目录执行 `python3 -m http.server 8765 --bind 127.0.0.1`，打开 http://127.0.0.1:8765/ 并选择“中文”。从稀疏观测开始，比较最低与最高峰值，点击图形或用方向键选模型和距离。把阈值调到 9.25 毫秒，观察可行距离收缩成一个点。双检波器案例中，单点无法覆盖所有模型，两个位置配合可保证至少一个位置领先 1.383 毫秒。矛盾案例中，统一放宽 7 毫秒后才有解。

可在“编辑数据”中粘贴 lab.json 或导出报告里的 input 对象。speeds 为三层递增波速，单位米每秒。h1、h2 分别为两层厚度上下限，单位米。margin 为所需领先毫秒数。picks 的每行依次为炮检距、最早和最晚初至时间，单位米和毫秒。刷新会重置，导出 JSON 可保留未舍入结果。计算在浏览器内完成。

用 Node 和 Python 3.12 执行 `sh tests/run.sh` 即可离线复核。安装上方锁定的开发依赖后可加跑性能与浏览器测试。教学时间选自 SERC 实验讲义第 3 页，速度、厚度约束和误差均为假设，其余案例为模拟。仅适用于水平层、已知且递增的波速。时间领先无法保证现场可识别性。详见[技术报告](REPORT.md)及 [MIT 许可](LICENSE)。
