import {chromium} from 'playwright'
import {createServer} from 'node:http'
import {readFileSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {verify} from '../cli.mjs'
import {sparse,lab,conflict,split} from '../examples.mjs'

const root=resolve(process.env.STATIC_ROOT||'.')
const files={'index.html':'text/html','style.css':'text/css','app.mjs':'text/javascript',
  'examples.mjs':'text/javascript','engine.mjs':'text/javascript','LICENSE':'text/plain'}
const dir=resolve(process.env.CAPTURE||'dist/shots')
mkdirSync(dir,{recursive:true})
const disk=f=>readFileSync(resolve(root,f))
let server,url=process.argv[2]
if(!url) {
  server=createServer((req,res)=>{
    const file=req.url.slice('/breakshelf/'.length)||'index.html'
    if(!req.url.startsWith('/breakshelf/') || !Object.hasOwn(files,file))
      return res.writeHead(404).end()
    res.writeHead(200,{'content-type':files[file]+';charset=utf-8'})
    res.end(disk(file))
  })
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
  url='http://127.0.0.1:'+server.address().port+'/breakshelf/'
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'})
console.log('Chromium',browser.version(),process.argv[2]||'local /breakshelf/')
try {
 for(const width of [1280,390,320]){
  const page=await browser.newPage({viewport:{width,height:width===1280?960:850},
    isMobile:width<500,hasTouch:width<500,acceptDownloads:true})
  page.setDefaultTimeout(8000)
  const errors=[],seen=new Set(),checks=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(['warning','error'].includes(m.type())) errors.push(m.text())})
  page.on('requestfailed',r=>{if(!r.url().endsWith('/LICENSE')) errors.push(r.url())})
  page.on('response',r=>{
    if(!r.url().startsWith(url)||!r.ok()) errors.push([r.url(),r.status()])
    const f=r.url().slice(url.length)||'index.html'
    seen.add(f)
    if(f!=='LICENSE') checks.push(r.body().then(b=>b.equals(disk(f))).catch(()=>false))
  })
  const el=s=>page.locator('#'+s)
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),String(width))
  async function download(button){
    const next=page.waitForEvent('download')
    await button.click()
    return await next
  }
  async function scan(){
    const v=await page.evaluate(async()=>(await window.axe.run()).violations.map(v=>[v.id,v.nodes.map(n=>n.target).slice(0,4)]))
    assert.deepEqual(v,[])
    await fit()
  }
  await page.goto(url)
  assert.deepEqual(errors,[])
  const read=id=>el(id).textContent()
  assert.match(await read('verdict'),/23–45/)
  assert.equal(await page.locator('html').getAttribute('lang'),'en')
  assert.ok((await Promise.all(checks)).every(Boolean))
  await page.reload()
  await page.addScriptTag({path:createRequire(import.meta.url).resolve('axe-core')})
  async function save(label,input){
    const path=dir+'/'+width+'-'+label+'.json'
    await (await download(el('download'))).saveAs(path)
    const data=JSON.parse(readFileSync(path))
    if(input) assert.deepEqual(data.input,input)
    assert.ok(verify(data),label)
    return data
  }
  await scan()
  await page.screenshot({path:dir+'/'+width+'-demo.png',fullPage:true})
  await save('demo',sparse)
  await page.evaluate(()=>document.querySelector('.plots').style.display='none')
  await el('margin').fill('2')
  await page.evaluate(()=>document.querySelector('.plots').style.removeProperty('display'))
  await page.waitForFunction(()=>document.querySelector('#window').textContent.includes('24–43.33'))
  await el('margin').fill('1')
  assert.match(await read('model'),/9.25/)
  await el('low').press('Enter')
  assert.match(await read('model'),/−11.32/)
  await el('map').press('End')
  assert.match(await read('model'),/9.25/)
  await el('probe').press('Home')
  assert.equal(+(await el('probe').getAttribute('aria-valuenow')),0)
  await el('probe').press('ArrowRight')
  assert.ok(+(await el('probe').getAttribute('aria-valuenow'))>0)
  await el('map').click()
  assert.doesNotMatch(await read('model'),/9.25/)
  await el('high').click()
  await el('margin').fill('9.25')
  assert.match(await read('coverage'),/31.25/)
  await save('tangent',{...sparse,margin:9.25})
  await el('margin').fill('9.26')
  assert.match(await read('verdict'),/unattainable/)
  await scan()
  await el('slider').press('Home')
  assert.equal(await el('margin').inputValue(),'0.001')
  await el('example').selectOption('split')
  assert.match(await read('pair'),/1.38/)
  await save('pair',split)
  await scan()
  await el('lang').click()
  assert.equal(await page.locator('html').getAttribute('lang'),'zh-Hans')
  await el('example').selectOption('lab')
  assert.match(await read('bounds'),/42.32/)
  assert.match(await read('verdict'),/34.6/)
  await save('lab',lab)
  await scan()
  await page.screenshot({path:dir+'/'+width+'-zh.png',fullPage:true})
  await el('example').selectOption('conflict')
  assert.ok(await el('conflict').isVisible())
  assert.match(await read('conflict'),/40 m.*60 m/)
  await save('conflict',conflict)
  await scan()
  await el('apply').press('Enter')
  assert.ok(await el('results').isVisible())
  assert.equal((await save('widened')).feasible,true)
  await el('edit').click()
  await el('editor').fill('{')
  assert.ok(await el('download').isDisabled())
  await el('lang').click()
  assert.match(await read('error'),/Invalid JSON/)
  await scan()
  await el('editor').fill(JSON.stringify({...lab,margin:0}))
  assert.ok(await el('download').isDisabled())
  await el('margin').fill('1')
  assert.match(await read('model'),/14.77/)
  const point={...split,h1:[1,1],h2:[10,10],picks:[[0,0,0]]}
  await el('editor').fill(JSON.stringify(point))
  assert.equal((await save('point',point)).cells[0].length,1)
  await page.locator('details summary').press('Enter')
  await scan()
  await el('reset').click()
  assert.ok(await el('conflict').isVisible())
  const license=page.locator('footer a')
  assert.equal(await license.getAttribute('href'),'./LICENSE')
  const bytes=await license.evaluate(async link=>{
    const response=await fetch(link.href)
    if(!response.ok) throw Error('License HTTP '+response.status)
    return Array.from(new Uint8Array(await response.arrayBuffer()))
  })
  assert.deepEqual(Buffer.from(bytes),disk('LICENSE'))
  assert.deepEqual(errors,[])
  assert.ok((await Promise.all(checks)).every(Boolean))
  for(const f of Object.keys(files)) if(f!=='LICENSE') assert.ok(seen.has(f))
  console.log(width,'reload, EN/ZH, seven axe scans, keyboard, lead threshold, receiver pair, conflict, expansion, invalid input, 7 JSON downloads, assets, clean console')
  await page.close()
 }
} finally {
 await browser.close()
 server?.close()
}
