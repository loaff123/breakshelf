// Distances in metres, times in ms. Closed sets, including segments and singletons.
const EPS = 1e-10
const check = (ok, key) => { if (!ok) throw Error('INVALID '+key) }
const inRange = (x,a,b) => Number.isFinite(x) && a<=x && x<=b
const tuple = (v,n) => Array.isArray(v) && v.length===n
const clamp = (x,a,b) => Math.min(b,Math.max(a,x))

function validate(input) {
  const fields = ['speeds','h1','h2','margin','picks']
  check(input && typeof input==='object' && Object.keys(input).length===fields.length &&
    fields.every(k=>Object.hasOwn(input,k)), 'fields')
  const {speeds,margin,picks} = input
  check(tuple(speeds,3) && inRange(speeds[0],100,10000) &&
    inRange(speeds[1],speeds[0]+10,10000) && inRange(speeds[2],speeds[1]+10,10000), 'speeds')
  for(const key of ['h1','h2']) {
    const v = input[key]
    check(tuple(v,2) && inRange(v[0],.1,100) && inRange(v[1],v[0],100),key)
  }
  check(inRange(margin,.001,100),'margin')
  check(Array.isArray(picks) && inRange(picks.length,1,4096),'picks')
  let last=-1
  for(const p of picks) {
    check(tuple(p,3) && inRange(p[0],0,5000) && p[0]>last &&
      inRange(p[1],0,60000) && inRange(p[2],p[1],60000),'pick after '+last)
    last=p[0]
  }
}

function coefficients({speeds}) {
  const [a,b,f]=speeds.map(v=>1000/v)
  const twice=(s,t)=>2*Math.sqrt((s-t)*(s+t))
  return {a,b,f,c:twice(a,b),d:twice(a,f),e:twice(b,f)}
}

// Unclipped intercept lines. Only their first-arrival envelope is used.
export function times(input,[u,v],x) {
  const {a,b,f,c,d,e}=coefficients(input)
  return [a*x,b*x+c*u,f*x+d*u+e*v]
}

// u = h1, z = d*h1 + e*h2. All lower time limits hold simultaneously.
// The least admissible (u,z) for these and the box dominates feasibility:
// larger coordinates cannot bring a late first arrival back below a cap.
function floorModel(input,k,extra,failed=null) {
  const {a,b,f,c,d,e}=k
  const [y,Y]=input.h2, U=input.h1[1]
  const top=d*U+e*Y
  let u=input.h1[0], z=0, fromU=0, fromZ=0
  for(let i=0;i<input.picks.length;i++) {
    const [x,lo]=input.picks[i]
    const t=lo-extra
    if (Math.min(a*x,b*x+c*U,f*x+top)+EPS<t) {
      failed?.push(i+1)
      return null
    }
    if ((t-b*x)/c>u) {
      u=(t-b*x)/c
      fromU=i+1
    }
    if (t-f*x>z) {
      z=t-f*x
      fromZ=i+1
    }
  }
  z=Math.min(z,top)
  u=Math.min(U,Math.max(u,(z-e*Y)/d))
  z=Math.max(z,d*u+e*y)
  for(let i=0;i<input.picks.length;i++) {
    const [x,,hi]=input.picks[i]
    if (Math.min(a*x,b*x+c*u,f*x+z)>hi+extra+EPS) {
      failed?.push(...[fromU,fromZ,i+1].filter(Boolean))
      return null
    }
  }
  return {u,z}
}

// The active lower bounds and one failed cap certify infeasibility.
// Trim redundant observations. This need not be the only conflict.
function conflict(input,k,failed) {
  let ids=[...new Set(failed)].sort((a,b)=>a-b)
  for(const id of [...ids]) {
    const rest=ids.filter(i=>i!==id)
    if(!floorModel({...input,picks:rest.map(i=>input.picks[i-1])},k,0)) ids=rest
  }
  return ids
}

// Intersect one vertical slab with the two diagonal intercept limits and
// the thickness box. Walk its bottom edge rightwards, then the top leftwards.
function slab(cells,left,right,lower,upper,[y,Y],{d,e}) {
  // Compare time residuals before division by a possibly small coefficient.
  if (upper+EPS<Math.max(lower,d*left+e*y)) return
  upper=Math.max(upper,lower)
  const hi=Math.min(right,(upper-e*y)/d)
  const end=Math.max(left,hi)
  const points=[]
  for(const [start,stop,bound] of [[left,end,lower],[end,left,upper]]) {
    const kink=(bound-e*(bound===lower?y:Y))/d
    const add=u=>{
      const v=clamp((bound-d*u)/e,y,Y)
      if (!points.some(([p,q])=>Math.abs(p-u)<1e-12 && Math.abs(q-v)<1e-12)) points.push([u,v])
    }
    add(start)
    if(kink>left && kink<end) add(kink)
    add(stop)
  }
  cells.push(points)
}

function cellsFor(input,k,floor) {
  const {a,b,f,c}=k
  const events=[]
  for(const [x,,hi] of input.picks) {
    // If the direct branch already meets the cap there is no disjunction.
    if (a*x<=hi+EPS) continue
    // Snap roundoff at the least model consistently with floorModel.
    let until=(hi-b*x)/c, cap=hi-f*x
    if (until<floor.u && b*x+c*floor.u<=hi+EPS) until=floor.u
    if (cap<floor.z && f*x+floor.z<=hi+EPS) cap=floor.z
    if(until<input.h1[1]) events.push([until,cap])
  }
  events.sort((p,q)=>p[0]-q[0])
  const cells=[]
  let left=floor.u, upper=Infinity
  for(const [until,cap] of events) {
    if(cap>=upper) continue
    // The old cap still applies exactly at the step. Include the shared edge.
    if(until>=left) {
      slab(cells,left,until,floor.z,upper,input.h2,k)
      left=Math.max(left,until)
    }
    upper=cap
  }
  slab(cells,left,input.h1[1],floor.z,upper,input.h2,k)
  return cells
}

// A model's lead is a tent, its apex is the direct/deep intersection.
// All three intercepts, the apex and window endpoints are affine in h1,h2.
function describe(model,{a,b,f,c,d,e},margin) {
  const [u,v]=model
  const q=c*u, r=(d-c)*u+e*v
  const offset=(q+r)/(a-f)
  return {model,offset,lead:(a-b)*offset-q,q,r,L:(q+margin)/(a-b),R:(r-margin)/(b-f)}
}

function projection(vertices,margin) {
  let left=Infinity,right=-Infinity
  for(let i=0;i<vertices.length;i++) {
    const p=vertices[i], q=vertices[(i+1)%vertices.length]
    if(p.lead>=margin-EPS) {
      left=Math.min(left,p.L)
      right=Math.max(right,p.R)
    }
    if((p.lead<margin)!==(q.lead<margin)) {
      const t=(margin-p.lead)/(q.lead-p.lead)
      const x=p.offset+t*(q.offset-p.offset)
      left=Math.min(left,x)
      right=Math.max(right,x)
    }
  }
  return left===Infinity?null:[left,Math.max(left,right)]
}

const witness=({model,offset,lead})=>({model,offset,lead})

// Two stations, with the better one chosen separately in each model.
// At fixed h1 the hardest model has smallest z. Its r = z - c*h1
// is V-shaped. Split to the right of the trough so that the two groups'
// one-station worst leads are equal. See REPORT.md for optimality.
function twoStations(k,floor,input,[start,end]) {
  const {a,b,f,c,d,e}=k
  const trough=clamp((floor.z-e*input.h2[0])/d,start,end)
  const balance=(b-f)*c
  const cut=trough+(end-trough)*balance/(balance+(a-b)*(d-c))
  const r=u=>Math.max(floor.z,d*u+e*input.h2[0])-c*u
  const x=(c*cut+r(trough))/(a-f), y=(c*end+r(cut))/(a-f)
  return {offsets:[x,y],lead:Math.min((a-b)*x-c*cut,(a-b)*y-c*end),cut}
}

export function solve(input) {
  validate(input)
  const k=coefficients(input)
  const failed=[]
  const floor=floorModel(input,k,0,failed)
  if(!floor) {
    let lo=0,hi=60000
    for(let i=0;i<48;i++) {
      const mid=(lo+hi)/2
      if(floorModel(input,k,mid)) hi=mid
      else lo=mid
    }
    return {input,feasible:false,conflictPicks:conflict(input,k,failed),slack:hi,cells:[],possible:[],guaranteed:null,
      ranges:null,low:null,high:null,robust:null,pair:null}
  }
  const cells=cellsFor(input,k,floor)
  const ranges={h1:[Infinity,-Infinity],h2:[Infinity,-Infinity],depth:[Infinity,-Infinity]}
  const possible=[]
  let low,high,maxQ=-Infinity,minR=Infinity
  for(const cell of cells) {
    const vertices=cell.map(m=>describe(m,k,input.margin))
    for(const p of vertices) {
      if (!low || p.lead<low.lead) low=witness(p)
      if (!high || p.lead>high.lead) high=witness(p)
      const [u,v]=p.model
      for(const [key,value] of [['h1',u],['h2',v],['depth',u+v]]) {
        const range=ranges[key]
        range[0]=Math.min(range[0],value)
        range[1]=Math.max(range[1],value)
      }
      maxQ=Math.max(maxQ,p.q)
      minR=Math.min(minR,p.r)
    }
    const interval=projection(vertices,input.margin)
    if(interval) {
      const last=possible.at(-1)
      if(last && last[1]+EPS>=interval[0]) last[1]=Math.max(last[1],interval[1])
      else possible.push(interval)
    }
  }
  const offset=(maxQ+minR)/(k.a-k.f)
  const lead=(k.a-k.b)*offset-maxQ
  const L=(maxQ+input.margin)/(k.a-k.b), R=(minR-input.margin)/(k.b-k.f)
  return {input,feasible:true,conflictPicks:[],slack:0,cells,possible,
    guaranteed:lead>=input.margin-EPS?[L,Math.max(L,R)]:null,
    ranges,low,high,robust:{offset,lead},pair:twoStations(k,floor,input,ranges.h1)}
}
