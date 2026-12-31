import {solve, times} from './engine.mjs'
import * as examples from './examples.mjs'

const $ = id => document.getElementById(id)
const labels = [...document.querySelectorAll('[data-zh]')].map(el => [el, el.textContent])
const tr = (en,zh) => chinese ? zh : en
const fmt = (x,n=2) => String(Math.abs(x)<1e-10?0:+x.toFixed(n)||+x.toPrecision(2)).replace('-', '−')
const dist = x => fmt(x)+' m'
const ms = x => fmt(x)+' ms'
const interval = a => !a ? tr('None','无') : a[1]-a[0]<1e-10 ? dist(a[0]) : fmt(a[0])+'–'+dist(a[1])
const item = (name,value,color='') => `<div class="${color}">${name}<b>${value}</b></div>`
const clamp = (x,a,b) => Math.min(b,Math.max(a,x))
const example = () => examples[$('example').value]
let chinese=false, report, model, offset, witness, mapAxis, timeAxis, dragging
const encoded = data => JSON.stringify(data,null,2).replace(/\[\s+([\d.e+-]+),\s+([\d.e+-]+)(?:,\s+([\d.e+-]+))?\s+\]/g,
  (_,a,b,c)=>'['+[a,b,c].filter(Boolean).join(', ')+']')

function drawLayers({speeds}){
  const colors=['#e5e8d4','#b1d9cb','#245458']
  const mobile=window.matchMedia('(max-width:780px)').matches
  const shade=i => i===2?'white':'#142f32'
  // Schematic, with horizontal compression for nearly equal speeds.
  const run=(v,w)=>28*v/Math.sqrt(w*w-v*v)
  const [a,b,c]=speeds
  const scale=Math.min(1,33/run(a,b),90/(run(a,c)+run(b,c)))
  const u=run(a,b)*scale, v=run(a,c)*scale, w=v+run(b,c)*scale
  $('layers').innerHTML = mobile ?
    speeds.map((v,i)=>`<span style="background:${colors[i]};color:${shade(i)}">v${'₁₂₃'[i]} ${v} m/s</span>`).join('') :
    `<svg viewBox="0 0 350 108" role="img" aria-label="${tr('Layer speeds','分层速度')} ${speeds.join(', ')} m/s">
      <path d="M0 23H350" stroke="#142f32" stroke-width="2"/>
      <g stroke="#142f32" fill="#142f32">
      ${Array.from({length:9},(_,i)=>`<path d="M${64+i*24} 22v-7h-3v-4h6v4h-3z"/>`).join('')}
      </g>
      <path d="M23 20v-16m-5 10-6-5m16 5 6-5" stroke="#a53c12" stroke-width="2"/>
      ${speeds.map((v,i)=>`<rect y="${24+i*28}" width="350" height="28" fill="${colors[i]}"/>
      <text x="340" y="${43+i*28}" text-anchor="end" fill="${shade(i)}" font-size="13">v${'₁₂₃'[i]} = ${v} m/s</text>`).join('')}
      <path d="M23 24L${23+v} 52L${23+w} 80H${232-w}L${232-v} 52L232 24M23 24L${23+u} 52H${112-u}L112 24" stroke="#a53c12" stroke-width="2" fill="none"/>
    </svg>`
}

function render(){
  $('download').disabled=!report
  $('results').hidden=!report?.feasible
  $('conflict').hidden=!report || report.feasible
  $('layers').hidden=!report
  $('error').hidden=!!report
  if(!report){$('source').textContent='';return}
  const {input,slack,possible,guaranteed,robust,ranges,low,high}=report
  drawLayers(input)
  const changed = JSON.stringify({...input,margin:1})!==JSON.stringify({...example(),margin:1})
  $('source').innerHTML = input.picks.length+tr(' picks · ',' 个观测点 · ')+
    (changed ? tr('Edited input. Check the assumed speeds, bounds and pick bands in Edit data.','已编辑数据。请在“编辑数据”中查看假定的速度、厚度范围和拾取区间。') :
    $('example').value==='lab' ?
    tr('Selected teaching times from ','教学数据选自 ')+
    '<a href="https://serc.carleton.edu/download/files/33537/assignment_0.29316700.pdf">SERC GLY3160/PHY3160 Lab 6, p. 3</a>'+
    tr('. Speeds of 700, 2016 and 6100 m/s, thickness bounds and ±0.15 ms bands are assumed.','。速度 700、2016 和 6100 m/s、厚度范围和 ±0.15 ms 误差均为假设。') :
    $('example').value==='split' ? tr('Synthetic survey with two widely separated picks.','仅有两个相距较远的观测点的模拟数据。') :
    $('example').value==='conflict' ? tr('Simulated survey with a deliberately altered pick at 60 m.','模拟数据，特意修改了 60 m 处的观测值。') :
    tr('Synthetic survey with a gap between 20 and 40 m.','模拟数据，20 至 40 m 之间未布设检波器。'))
  if (!report.feasible){
    const widen=extra=>({...input,picks:input.picks.map(([x,l,h])=>[x,Math.max(0,l-extra),Math.min(60000,h+extra)])})
    const rounded=Math.round(slack*1000)/1000
    const extra=solve(widen(rounded)).feasible?rounded:rounded+.001
    const offsets=(report.conflictPicks??[]).map(i=>dist(input.picks[i-1][0])).join(', ')
    $('conflict').innerHTML=`<h2>${tr('No thickness pair fits','没有可行的厚度组合')}</h2>
      <p>${tr('These offsets already conflict under the current assumptions','在当前假设下，以下观测距离已足以导致矛盾')} · ${offsets}</p>
      <p>${tr('Minimum extra tolerance on each side of every band','各区间两端至少需增加的容差')} ≈ ${fmt(slack,5)} ms</p>
      <button id="apply">${tr('Widen bands by','扩展时间区间')} ±${fmt(extra,3)} ms</button>`
    $('apply').onclick=()=>load(widen(extra))
    return
  }
  const some=possible.length>0
  $('verdict').innerHTML=`<strong class="${guaranteed?'all':some?'some':'none'}">${guaranteed?tr('Shared lead window','存在共同区间'):some?tr('Model dependent','取决于模型'):tr('Lead unattainable','无法达到要求')}</strong> `+
    (guaranteed?tr('All fits meet the required lead at ','所有模型均达到要求的距离为 ')+interval(guaranteed):
    some?tr('Possible at ','可达到要求的距离为 ')+possible.map(interval).join(', ')+tr('. No offset works for all fits.','。没有任何距离对所有模型都适用。'):
    tr('The largest possible lead is ','最大可能领先时间为 ')+ms(high.lead))
  $('coverage').innerHTML=item(tr('At least one model','至少一个模型'),possible.map(interval).join(', ')||interval(null))+item(tr('Every model','所有模型'),interval(guaranteed))
  $('best').textContent=tr('The best worst-case lead is ','最坏情况下的最优领先时间为 ')+ms(robust.lead)+tr(' at ','，对应炮检距 ')+dist(robust.offset)+tr('. A negative lead means another wave arrives first.','。负值表示其他波先到达。')
  $('pair').textContent=Math.abs(report.pair.offsets[1]-report.pair.offsets[0])<1e-10?
    tr('A second receiver cannot improve the worst-case lead.','增加第二个检波器无法提高最坏情况下的领先时间。'):
    tr('Two receivers at ','双检波器位于 ')+report.pair.offsets.map(dist).join(tr(' and ',' 和 '))+tr(' give a worst-case lead of ','，最坏情况下的领先时间为 ')+ms(report.pair.lead)+tr(', counting the better receiver in each model.','，各模型分别采用领先时间较大的检波器。')
  $('bounds').innerHTML=item(tr('Upper thickness','上层厚度'),interval(ranges.h1))+item(tr('Middle thickness','中间层厚度'),interval(ranges.h2))+item(tr('Depth to deep layer','深层顶面深度'),interval(ranges.depth))
  for (const key of ['low','high']) {
    $(key).setAttribute('aria-pressed',witness===key)
    $(key).title=ms(report[key].lead)
  }
  plots()
}

function measure(m){
  const {input}=report
  const [a,b,f]=input.speeds.map(v=>1000/v)
  const [,q,z]=times(input,m,0)
  const x=z/(a-f)
  const lead=(a-b)*x-q
  const l=(q+input.margin)/(a-b), r=(z-q-input.margin)/(b-f)
  return {x,lead,window:lead>=input.margin-1e-10?[l,Math.max(l,r)]:null}
}

function ticks(lo,hi,count){
  const rough=(hi-lo)/count
  const scale=10**Math.floor(Math.log10(rough))
  const step=[1,2,2.5,5,10].find(n=>n*scale>=rough)*scale
  const values=[]
  for(let i=Math.ceil(lo/step);i*step<=hi+step*1e-8;i++) values.push(i*step)
  return values
}
function axis(id,xTitle,yTitle,[l,r],[b,t]){
  const svg=$(id)
  const W=svg.clientWidth,H=svg.clientHeight
  const yTicks=ticks(b,t,6)
  const left=12+Math.max(3,...yTicks.map(v=>fmt(v,5).length))*7
  const right=W-19,top=25,base=H-43
  const X=x=>left+(right-left)*(x-l)/(r-l)
  const Y=y=>base-(base-top)*(y-b)/(t-b)
  const v=(n,x,y,align='middle')=>`<text x="${x}" y="${y}" text-anchor="${align}">${n}</text>`
  const grid=(x,y,X,Y)=>`<path d="M${x} ${y}L${X} ${Y}" stroke="#dde2dc"/>`
  const start=v(yTitle,left,14,'start')+v(xTitle,(left+right)/2,H-2)+
    ticks(l,r,Math.max(2,(right-left)/58)).map(x=>grid(X(x),top,X(x),base)+v(fmt(x,5),X(x),base+18)).join('')+
    yTicks.map(y=>grid(left,Y(y),right,Y(y))+v(fmt(y,5),left-8,Y(y)+4,'end')).join('')+
    `<path d="M${left} ${top}V${base}H${right}" fill="none" stroke="#7d8c8b"/>
    <clipPath id="${id}Clip"><rect x="${left}" y="${top}" width="${right-left}" height="${base-top}"/></clipPath>`
  const read=e=>{
    const box=svg.getBoundingClientRect()
    return [l+(r-l)*(e.clientX-box.left-left)/(right-left),b+(t-b)*(base-e.clientY+box.top)/(base-top)]
  }
  return {X,Y,read,start,left,right,top,base,l,r,b,t}
}
function padded([l,h]){
  const pad=Math.max(.0001,(h-l)*.085)
  return [Math.max(0,l-pad),h+pad]
}
function leadPart(cell){
  const out=[]
  const d=cell.map(m=>measure(m).lead-report.input.margin+1e-10)
  cell.forEach((p,i)=>{
    const j=(i+1)%cell.length
    if(d[i]>=0) out.push(p)
    if((d[i]>=0)!==(d[j]>=0)) out.push(p.map((x,k)=>x+(cell[j][k]-x)*d[i]/(d[i]-d[j])))
  })
  return out
}

function drawSpace(){
  const {ranges,cells}=report
  mapAxis=axis('space',tr('Upper thickness h₁ (m)','上层厚度 h₁ (m)'),tr('Middle thickness h₂ (m)','中间层厚度 h₂ (m)'),padded(ranges.h1),padded(ranges.h2))
  const {X,Y,start}=mapAxis
  const shape=c=>c.length>1?'M'+c.map(([x,y])=>X(x)+' '+Y(y)).join('L')+'Z':c.length?`M${X(c[0][0])} ${Y(c[0][1])}h.01`:''
  $('space').innerHTML=start+`
    <pattern id="stripe" width="6" height="6" patternUnits="userSpaceOnUse">
    <rect width="6" height="6" fill="#e4e6dd"/><path d="M0 6L6 0" stroke="#a2aba5"/></pattern>
    <g stroke-linecap="round" stroke-linejoin="round" stroke-width="2">
    <path d="${cells.map(shape).join('')}" fill="url(#stripe)" stroke="#657471"/>
    <path d="${cells.map(c=>shape(leadPart(c))).join('')}" fill="#42b3a0" stroke="#006d65"/>
    </g>
    <g transform="translate(${X(model[0])} ${Y(model[1])})" stroke="#142f32">
      <circle r="7" fill="white" stroke-width="2"/><circle r="3" fill="#142f32"/>
    </g>`
  const {lead}=measure(model)
  $('model').innerHTML=item('h₁',dist(model[0]))+item('h₂',dist(model[1]))+item(tr('Peak lead','峰值'),ms(lead))
  $('map').setAttribute('aria-label',tr('Feasible thickness map','可行厚度图'))
}

function drawTimes(){
  const {input}=report
  const {window:win,x}=measure(model)
  const picks=input.picks
  const end=Math.max(picks.at(-1)[0],x*1.2,win?.[1]||0)*1.055
  const values=d=>times(input,model,d)
  const ymax=Math.max(...picks.map(p=>p[2]),Math.min(...values(end)))*1.13
  timeAxis=axis('arrivals',tr('Offset (m)','炮检距 (m)'),tr('Travel time (ms)','走时 (ms)'),[0,end],[0,ymax])
  const {start,X,Y,top,base,left,right}=timeAxis
  const colors=['#006d65','#ad4010','#604c93']
  const [a,b,f]=input.speeds.map(v=>1000/v)
  const [,q,z]=values(0)
  const points=[0,q/(a-b),(z-q)/(b-f),x,end].filter(d=>d>=0&&d<=end).sort((a,b)=>a-b)
  let paths=win?`<rect x="${X(win[0])}" y="${top}" width="${Math.max(1,X(win[1])-X(win[0]))}" height="${base-top}" fill="#fce7ce"/>`:''
  for (const [i,c] of colors.entries()){
    paths+=`<path d="M${left} ${Y(values(0)[i])}L${right} ${Y(values(end)[i])}" stroke="${c}" stroke-width="1.6" stroke-dasharray="5 4" opacity=".8"/>`
  }
  for(let i=1;i<points.length;i++){
    const l=points[i-1],h=points[i],mid=values((l+h)/2)
    const c=colors[mid.indexOf(Math.min(...mid))]
    paths+=`<path d="M${X(l)} ${Y(Math.min(...values(l)))}L${X(h)} ${Y(Math.min(...values(h)))}" stroke="${c}" stroke-linecap="round" stroke-width="3.6"/>`
  }
  const many=picks.length>120
  for(const [d,l,h] of picks){
    paths+=`<path d="M${X(d)} ${Y(l)}V${Y(h)}m-3 0h6M${X(d)-3} ${Y(l)}h6" stroke="#142f32" stroke-width="${many?.6:1.7}"/>`
    if(!many)paths+=`<circle cx="${X(d)}" cy="${Y((h+l)/2)}" r="3.5" fill="white" stroke="#142f32" stroke-width="2"/>`
  }
  $('arrivals').innerHTML=start+`<g clip-path="url(#arrivalsClip)">${paths}<g id="cursor"></g></g>`
  $('window').textContent=tr('Selected model’s window · ','所选模型的区间 · ')+interval(win)
  $('probe').setAttribute('aria-label',tr('Offset in metres','炮检距（米）'))
  $('probe').setAttribute('aria-valuemax',end)
  inspect(offset??x)
}

function inspect(d){
  const {X,Y,top,base,r}=timeAxis
  offset=clamp(d,0,r)
  const [a,b,f]=times(report.input,model,offset)
  const lead=Math.min(a,f)-b
  $('cursor').innerHTML=`<path d="M${X(offset)} ${top}V${base}" stroke="#142f32" stroke-dasharray="3 3"/>
    <circle cx="${X(offset)}" cy="${Y(Math.min(a,b,f))}" r="5" fill="#142f32" stroke="white" stroke-width="2"/>`
  $('readings').innerHTML=item(tr('Offset','炮检距'),dist(offset))+item(tr('Direct','直达波'),ms(a),'direct')+
    item(tr('Middle','中间层'),ms(b),'middle')+item(tr('Deep','深层'),ms(f),'deep')+item(tr('Lead','领先时间'),ms(lead))
  $('probe').setAttribute('aria-valuenow',offset)
  $('probe').setAttribute('aria-valuetext',dist(offset)+' · '+tr('Lead ','领先 ')+ms(lead))
}
function plots(){
  if(!report?.feasible) return
  // Skip transient zero-size layouts. ResizeObserver redraws once visible.
  if(['space','arrivals'].some(id=>$(id).clientWidth<120 || $(id).clientHeight<80)) return
  drawSpace()
  drawTimes()
}

// Project a request onto each convex piece in screen space. Points
// inside the polygon stay fixed, including thin and near-singular cells.
function selectAt(u,v){
  const {X,Y}=mapAxis
  const [x,y]=[X(u),Y(v)]
  let nearest=Infinity, winner
  for(const cell of report.cells){
    let inside=false
    for(const [i,p] of cell.entries()){
      const q=cell[(i+1)%cell.length]
      const a=X(p[0]), b=Y(p[1]), dx=X(q[0])-a, dy=Y(q[1])-b
      if ((b>y)!==(b+dy>y) && x<a+(y-b)*dx/dy) inside=!inside
      const k=clamp(((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1),0,1)
      const dist=Math.hypot(a+dx*k-x,b+dy*k-y)
      if(dist<nearest){
        nearest=dist
        winner=p.map((c,j)=>c+(q[j]-c)*k)
      }
    }
    if(inside){winner=[u,v];break}
  }
  choose(null,winner)
}
function choose(key,m){
  witness=key
  model=m??report[key].model
  offset=null
  render()
}
for(const id of ['map','probe']){
  const host=$(id)
  const move=e=>{
    if(!report?.feasible)return
    if(id==='map') selectAt(...mapAxis.read(e))
    else inspect(timeAxis.read(e)[0])
  }
  host.onpointerdown=e=>{
    if(e.button!==0)return
    host.setPointerCapture(e.pointerId)
    dragging=id
    move(e)
  }
  host.onpointermove=e=>{if(dragging===id)move(e)}
  host.onlostpointercapture=()=>dragging=null
  host.onkeydown=e=>{
    if(!report?.feasible)return
    const direction={ArrowRight:1,ArrowLeft:-1,ArrowUp:1,ArrowDown:-1}[e.key]
    if(!direction && !['Home','End'].includes(e.key))return
    e.preventDefault()
    if(id==='probe'){
      inspect(direction?offset+direction*timeAxis.r/(e.shiftKey?10:100):e.key==='Home'?0:timeAxis.r)
    }else if(!direction)choose(e.key==='Home'?'low':'high')
    else{
      const {r,l,b,t}=mapAxis
      const step=direction/(e.shiftKey?8:55)
      const horiz=e.key==='ArrowRight'||e.key==='ArrowLeft'
      selectAt(model[0]+(horiz?step*(r-l):0),model[1]+(horiz?0:step*(t-b)))
    }
  }
}
function update(origin){
  try{
    const keepModel=origin==='margin'&&report?.feasible
    const data=JSON.parse($('editor').value)
    if(origin==='margin')data.margin=$('margin').valueAsNumber
    report=solve(data)
    if(origin!=='margin')$('margin').value=data.margin
    else $('editor').value=encoded(data)
    if(!keepModel||data.margin>+$('slider').max)
      $('slider').max=Math.min(100,Math.max(10,Math.ceil(data.margin),Math.ceil(report.high?.lead||0)))
    $('slider').value=data.margin
    $('slider').setAttribute('aria-valuetext',data.margin+' ms')
    $('slider').disabled=false
    if(report.feasible&&!keepModel){
      witness='high'
      model=report.high.model
      offset=null
    }
  }catch(e){
    report=null
    $('slider').disabled=origin!=='margin'
    $('error').textContent=e instanceof SyntaxError ? tr('Invalid JSON. Check brackets, commas and numbers.','JSON 格式有误，请检查括号、逗号和数字。') :
      tr('Invalid input. Check ','输入有误，请检查 ')+e.message.replace(/^INVALID /,'')+'.'
  }
  render()
}
function load(data){
  $('editor').value=encoded(data)
  update()
}
$('low').onclick=()=>choose('low')
$('high').onclick=()=>choose('high')
$('editor').oninput=()=>update('editor')
$('reset').onclick=$('example').onchange=()=>load(example())
$('edit').onclick=()=>{
  $('custom').hidden=!$('custom').hidden
  $('edit').setAttribute('aria-expanded',!$('custom').hidden)
  if(!$('custom').hidden)$('editor').focus({preventScroll:true})
}
$('margin').oninput=()=>update('margin')
$('slider').oninput=()=>{
  $('margin').value=$('slider').value
  update('margin')
}
$('lang').onclick=()=>{
  chinese=!chinese
  document.documentElement.lang=chinese?'zh-Hans':'en'
  document.title='BreakShelf · '+tr('Seismic refraction','地震折射法')
  $('lang').lang=chinese?'en':'zh-Hans'
  $('lang').textContent=tr('中文','English')
  for(const [el,en] of labels)el.textContent=tr(en,el.dataset.zh)
  if(report) render()
  else if($('slider').disabled)update('editor')
  else update('margin')
}
$('download').onclick=()=>{
  if(!report)return
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}))
  link.download='breakshelf.json'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
window.matchMedia("(max-width:780px)").addEventListener("change",()=>{if(report) drawLayers(report.input)})
const resize=new ResizeObserver(plots)
for(const id of ['space','arrivals']) resize.observe($(id))
load(example())
