import assert from 'node:assert/strict'
import {cpus,release} from 'node:os'
import {solve,times} from '../engine.mjs'
import {lab,sparse,conflict,split} from '../examples.mjs'

// Vector of precomputed branch offsets shared by a 51 x 51 regular grid.
// Stop on the first violated pick, no costly output construction.
function grid(card) {
  const [q0,q1]=card.h1,[r0,r1]=card.h2
  const [a,b,f]=card.speeds.map(v=>1000/v)
  const c=2*Math.sqrt(a*a-b*b),d=2*Math.sqrt(a*a-f*f),e=2*Math.sqrt(b*b-f*f)
  const rows=card.picks.map(([x,lo,hi])=>[x*a,x*b,x*f,lo-1e-10,hi+1e-10])
  let count=0,lo=Infinity,hi=-Infinity
  for(let i=0;i<=50;i++) {
    const u=q0+(q1-q0)*i/50, intercept=c*u
    loop:for(let j=0;j<=50;j++) {
      const v=r0+(r1-r0)*j/50,deep=d*u+e*v
      for(const [D,M,F,L,H] of rows) {
        const t=Math.min(D,M+intercept,F+deep)
        if(t<L || t>H) continue loop
      }
      count++
      lo=Math.min(lo,u+v)
      hi=Math.max(hi,u+v)
    }
  }
  return count?{count,depth:[lo,hi]}:null
}
const seed=501274
let state=seed
function rand(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/2**32}
const cards=[lab,sparse,split,conflict]
for(let i=0;i<300;i++){
  const model=[2+rand()*14,2+rand()*25]
  const width=[.01,.2,2][i%3]
  const picks=Array.from({length:12},(_,j)=>{
    const x=10*j+5
    const t=Math.min(...times(sparse,model,x))
    return [x,t-width,t+width]
  })
  cards.push({...sparse,h1:[1,17],h2:[1,28],picks})
}
const exact=x=>solve(x).ranges?.depth??null
function time(fn) {
  const t=performance.now()
  const output=cards.map(fn)
  return {ms:+(performance.now()-t).toFixed(3),output}
}
const gridMs=[],continuousMs=[]
let g,c
for(let i=0;i<6;i++) {
  if(i%2) { g=time(grid);c=time(exact) }
  else { c=time(exact);g=time(grid) }
  gridMs.push(g.ms)
  continuousMs.push(c.ms)
}
const widths=[.01,.2,2].map(halfMs=>({halfMs,missed:0,hits:0,totalLostSpanM:0}))
for(let i=4;i<cards.length;i++){
  const row=widths[(i-4)%3],r=c.output[i],b=g.output[i]
  assert.ok(r)
  if(!b) row.missed++
  else {
    row.hits++
    assert.ok(b.depth[0]>=r[0]-1e-7 && b.depth[1]<=r[1]+1e-7)
    row.totalLostSpanM+=(r[1]-r[0])-(b.depth[1]-b.depth[0])
  }
}
assert.equal(g.output[0],null)
assert.ok(c.output[0])
assert.equal(c.output[3],null)
assert.equal(g.output[3],null)

// Every cap is active. Force the sweep to materialize thousands of cells.
const stress={...sparse,h1:[3,15],h2:[1,36],picks:Array.from({length:4096},(_,j)=>{
  const x=65+30*j/4095
  return [x,45,39+.7*x]
})}
const timesMs=[]
for(let i=0;i<7;i++){
  const start=performance.now()
  const r=solve(stress)
  timesMs.push(+(performance.now()-start).toFixed(4))
  assert.equal(r.cells.length,4097)
  assert.ok(r.possible.length<=1)
}
const medianMs=timesMs.toSorted((a,b)=>a-b)[3],peakMiB=process.resourceUsage().maxRSS/1024
console.log(JSON.stringify({node:process.version,cpu:cpus()[0].model,linux:release(),seed,
  cards:cards.length,gridMs,continuousMs,widths,lab:{continuous:c.output[0],grid:g.output[0]},
  stress:{picks:4096,cells:4097,timesMs,medianMs,peakMiB}},null,2))
assert.ok(medianMs<2000 && peakMiB<512)
