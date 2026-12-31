import assert from 'node:assert/strict'
import {solve} from '../engine.mjs'
import {lab} from '../examples.mjs'

// Deterministic perturbations, no velocity prior or claim of field errors.
const levels=[.99,1,1.01], scenarios=[]
for(const a of levels) for(const b of levels) for(const f of levels) {
  const speeds=lab.speeds.map((v,i)=>v*[a,b,f][i])
  const r=solve({...lab,speeds})
  scenarios.push({speeds,depth:r.ranges?.depth??null,shared:r.guaranteed,slack:r.slack})
}
const good=scenarios.filter(s=>s.depth)
assert.ok(good.length>0 && good.length<27)
const envelope=rows=>[Math.min(...rows.map(r=>r.depth[0])),Math.max(...rows.map(r=>r.depth[1]))]
const original=solve(lab).ranges.depth
const deleted=lab.picks.map(([x],i)=>{
  const r=solve({...lab,picks:lab.picks.filter((_,j)=>i!==j)})
  const depth=r.ranges.depth
  assert.ok(depth[0]<=original[0]+1e-8 && depth[1]>=original[1]-1e-8)
  return {omittedOffset:x,depth,additionalSpan:(depth[1]-depth[0])-(original[1]-original[0])}
})
console.log(JSON.stringify({original,feasibleScenarios:good.length,depthHull:envelope(good),deleted,scenarios},null,2))
