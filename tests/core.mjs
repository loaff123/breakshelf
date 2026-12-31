import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {solve,times} from '../engine.mjs'
import {verify} from '../cli.mjs'
import {sparse,lab,split,conflict} from '../examples.mjs'

const read=f=>JSON.parse(readFileSync(f,'utf8'))
const near=(a,b,t=1e-7)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b)
const base=solve(sparse)
assert.ok(base.low.lead<0 && base.high.lead>1)
assert.deepEqual(base.possible,[[23,45]])
assert.equal(base.guaranteed,null)
assert.deepEqual(lab,read('lab.json'))
assert.deepEqual(solve(lab),read('evidence/lab.json'))
const two=solve(split)
assert.ok(two.low.lead>1 && two.robust.lead<0 && two.pair.lead>1)
assert.equal(two.guaranteed,null)
assert.deepEqual(solve(read('evidence/boundary.json')).cells,[[[1,1]]])
const triple={...sparse,h1:[1,20],h2:[1,40],picks:[[20,40,40],[40,0,59],[60,70,70]]}
assert.deepEqual(solve(triple).conflictPicks,[1,2,3])
near(solve(triple).slack,.5)
near(solve(conflict).slack,7)

for(const edit of [
  {margin:0},{margin:Infinity},{margin:'1'},{margin:NaN},{h1:[0,1]},{h2:[10,9]},
  {speeds:[600,500,1300]},{speeds:[200,209,220]},{speeds:[500,600]},
  {picks:[]},{picks:[[1,0,1],[1,1,2]]},{picks:[[5001,10,20]]},
  {picks:[[1,-1,10]]},{picks:[[1,5,4]]},{picks:[[1,1]]},{picks:[[1,2,3,4]]},
  {picks:Array.from({length:4097},(_,i)=>[i,0,100])},{extra:5}
]) assert.throws(()=>solve({...sparse,...edit}),/INVALID/)
for(const edit of [r=>r.cells.pop(),r=>r.high.model[0]+=1,r=>r.low.lead++,
  r=>r.possible[0][0]+=1,r=>r.pair.offsets.reverse(),r=>r.robust.lead=0]){
  const bad=structuredClone(base)
  edit(bad)
  assert.equal(verify(bad),false)
}
writeFileSync('dist/tampered.json',JSON.stringify({...base,cells:[]}))

// Independent Snell paths. Exclude head waves until their two oblique
// legs fit within the source-receiver separation.
function snell([a,b,c],[u,v],x) {
  function head(speed,layers) {
    let t=0,dx=0
    for(const [h,s] of layers) {
      const i=Math.asin(s/speed)
      dx+=2*h*Math.tan(i)
      t+=2*h/(s*Math.cos(i))
    }
    return dx>x ? Infinity : (t+(x-dx)/speed)*1000
  }
  return Math.min(1000*x/a,head(b,[[u,a]]),head(c,[[u,a],[v,b]]))
}
const seed=194910
let state=seed
function rand(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/2**32}
let worstMs=0, infeasible=0, exact=0
const valid=(card,h)=>card.picks.every(([x,l,r])=>{
  const t=Math.min(...times(card,h,x))
  return t>=l-1e-7 && t<=r+1e-7
})
for(let i=0;i<4000;i++){
  const v=100+rand()*4000
  const speeds=i%5===0?[9980,9990,10000]:[v,v+10+rand()*2000,v+2020+rand()*2000]
  const h=[.1+99.9*rand(),.1+99.9*rand()]
  const card={speeds,h1:[.1,100],h2:[.1,100],margin:.1,picks:[]}
  for(let j=0;j<6;j++) {
    const x=(j+rand())*800
    const t=snell(speeds,h,x)
    const error=Math.abs(t-Math.min(...times(card,h,x)))
    worstMs=Math.max(worstMs,error)
    card.picks.push([x,t,t])
  }
  const r=solve(card)
  assert.ok(r.feasible && r.cells.length)
  assert.ok(r.possible.length<=1)
  for(const p of [...r.cells.flat(),r.low.model,r.high.model]) assert.ok(valid(card,p))
  for(const [j,key] of ['h1','h2'].entries()) {
    const [lo,hi]=r.ranges[key]
    assert.ok(h[j]>=lo-1e-6 && h[j]<=hi+1e-6)
  }
  exact++
  if(i>=1000) continue
  const bad={...card,picks:card.picks.map(([x,t],i)=>[x,t+(i===3?3:0),t+(i===3?3:0)])}
  const z=solve(bad)
  if(z.feasible) continue
  infeasible++
  const ids=z.conflictPicks
  assert.ok(ids.length>=1 && ids.length<=3)
  const subset=ids.map(j=>bad.picks[j-1])
  assert.equal(solve({...bad,picks:subset}).feasible,false)
  if(ids.length>1) for(const a of subset)
    assert.ok(solve({...bad,picks:subset.filter(b=>a!==b)}).feasible)
  const widen=d=>bad.picks.map(([x,l,r])=>[x,Math.max(0,l-d),r+d])
  assert.ok(solve({...bad,picks:widen(z.slack+1e-7)}).feasible)
  if(z.slack>1e-7) assert.equal(solve({...bad,picks:widen(z.slack-1e-7)}).feasible,false)
}
assert.ok(worstMs<1e-7)
assert.ok(infeasible>500)
console.log(JSON.stringify({seed,exact,snellPaths:exact*6,worstMs,infeasible,mutations:6}))
