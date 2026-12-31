#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p dist
node tests/core.mjs
node cli.mjs lab.json >dist/report.json
cmp dist/report.json evidence/lab.json
node cli.mjs --verify dist/report.json
if node cli.mjs --verify dist/tampered.json >dist/guard.log 2>&1; then exit 1; fi
grep -q 'INVALID report' dist/guard.log
python3 -B tests/reference.py
node tests/study.mjs >dist/study.json
cmp dist/study.json evidence/study.json
if [ "${BENCH:-0}" = 1 ]; then node tests/bench.mjs; fi
if [ "${BROWSER:-0}" = 1 ]; then node tests/browser.mjs; fi
