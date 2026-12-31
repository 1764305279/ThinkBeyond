'use strict'
const {before, after, test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {pathToFileURL} = require('node:url')
const launchBrowser = require('./browser.cjs')
let browser
before(async () => { browser = await launchBrowser() })
after(async () => { await browser?.close() })
const solo = path.resolve('outputs/ThinkBeyond-Bubble.html')
const studio = path.resolve('outputs/ThinkBeyond.html')
const ui = id => '[data-bubble="'+id+'"]'
const nav = (p,id) => p.locator('[data-a="'+id+'"]').first().click()
const mode = p => p.getAttribute('.bubbleShell','data-mode')

async function open(t, file=solo, touch=false) {
  const p=await browser.newPage({
    viewport:touch?{width:390,height:844}:{width:1200,height:750},
    hasTouch:touch,isMobile:touch,locale:'zh-CN',reducedMotion:'reduce'
  })
  p.setDefaultTimeout(6500)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message.slice(0,100)))
  p.on('request',r=>{if (/^https?:/.test(r.url()))errors.push('remote request')})
  t.after(async()=>{await p.context().close();assert.deepEqual(errors,[])})
  await p.context().setOffline(true)
  // Capture actual input and output at the JS/WASM boundary, without
  // replacing the engine or injecting a result.
  await p.addInitScript(()=>{
    window.framesSeen=[]
    const instantiate=WebAssembly.Instance
    WebAssembly.Instance=new Proxy(instantiate,{
      construct(target,args) {
        const instance=Reflect.construct(target,args)
        const ex=instance.exports
        return {exports:{...ex,dispatch(){
          const ptr=ex.dispatch()
          const result=JSON.parse(new TextDecoder().decode(new Uint8Array(ex.memory.buffer,ptr,ex.response_len())))
          if(result?.arena) {
            framesSeen.push(result)
            if(framesSeen.length>10)framesSeen.shift()
          }
          return ptr
        }}}
      }
    })
  })
  await p.goto(pathToFileURL(file).href)
  return p
}
const latest=p=>p.evaluate(()=>framesSeen.at(-1))
const running=p=>p.waitForSelector('[data-mode=run]')
test('offline title, map selection, help, CPU movement, pause, resume and restart',async t=>{
  const p=await open(t)
  assert.doesNotMatch(fs.readFileSync(solo,'utf8'),/localStorage|weftarc|<script[^>]*src=|__WASM__|__SOURCE__/i)
  assert.equal(await mode(p),'title')
  await p.click(ui('full'))
  await p.waitForFunction(()=>document.fullscreenElement || document.querySelector('.bbExpanded'))
  await p.click(ui('full'))
  await p.waitForFunction(()=>!document.fullscreenElement && !document.querySelector('.bbExpanded'))
  await p.click(ui('next'))
  assert.equal(await p.innerText('.bbMap span'),'薄荷花园')
  await p.click(ui('sound'))
  assert.equal(await p.getAttribute(ui('sound'),'aria-label'),'打开音效')
  await p.click(ui('help'));await p.click(ui('close'))
  await p.click(ui('single'))
  await running(p)
  await p.keyboard.down('ArrowRight')
  await p.waitForFunction(()=>framesSeen.at(-1)?.arena.players[0].x>=1.5)
  await p.keyboard.up('ArrowRight')
  await p.keyboard.press('Space')
  await p.waitForFunction(()=>framesSeen.at(-1)?.arena.bubbles.some(b=>b.owner===0))
  await p.waitForFunction(()=>framesSeen.at(-1)?.arena.players[1].x<12 || framesSeen.at(-1)?.arena.players[1].y<8)
  await p.keyboard.press('p')
  const frozen=await latest(p)
  assert.equal(await mode(p),'pause')
  await p.waitForTimeout(150)
  assert.deepEqual(await latest(p),frozen)
  await p.click(ui('resume'))
  await p.waitForFunction(t=>framesSeen.at(-1).time>t,frozen.time)
  await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
  assert.equal(await mode(p),'pause')
  await p.click(ui('again'))
  assert.equal((await latest(p)).time,0)
  await p.click(ui('pause'));await p.click(ui('home'))
  assert.equal(await mode(p),'title')
})

test('one keyboard moves both players and trigger both bubbles without a CPU',async t=>{
  const p=await open(t)
  await p.click(ui('duel'))
  await running(p)
  for(const key of ['d','ArrowLeft','Space','Enter'])await p.keyboard.down(key)
  await p.waitForFunction(()=>framesSeen.at(-1)?.arena.bubbles.length===2)
  for(const key of ['d','ArrowLeft','Space','Enter'])await p.keyboard.up(key)
  const {players,bubbles}=(await latest(p)).arena
  assert.deepEqual(bubbles.map(b=>b.owner),[0,1])
  assert.ok(players[0].x>0 && players[1].x<12)
  await p.waitForFunction(()=>framesSeen.at(-1)?.arena.players.every(p=>p.hp===2))
  await p.click(ui('pause'))
  await p.click(ui('home'))
  await p.click(ui('single'))
  assert.equal((await latest(p)).arena.players[0].hp,3)
})

test('portrait and landscape accept simultaneous touch movement and placement',async t=>{
  const p=await open(t,solo,true)
  const client=await p.context().newCDPSession(p)
  for(const [width,height] of [[390,844],[844,390]]){
    await p.setViewportSize({width,height})
    await p.tap(ui('help'))
    const bounds=await p.locator('.bbPanel').boundingBox()
    assert.ok(bounds.y>=0 && bounds.y+bounds.height<=height+1)
    await p.tap(ui('close'))
    await p.tap(ui('duel'))
    await running(p)
    const touchPoints=[]
    for(const [id,selector] of ['.bbP0 [data-dir="1"]','.bbP0 .bbDrop','.bbP1 [data-dir="3"]','.bbP1 .bbDrop'].entries()){
      const r=await p.locator(selector).boundingBox()
      assert.ok(r?.width>10 && r.height>10)
      touchPoints.push({x:r.x+r.width/2,y:r.y+r.height/2,id})
    }
    await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints})
    await p.waitForFunction(()=>{
      const a=framesSeen.at(-1)?.arena
      return a?.bubbles.length===2 && a.players[0].x>.1 && a.players[1].x<11.9
    })
    await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await p.tap(ui('pause'));await p.tap(ui('home'))
  }
})

test('create, play to completion, export an immutable edition and republish a credited remix',async t=>{
  const p=await open(t,studio)
  if(await p.locator('.pcCreate').count())await p.click('[data-a=catalog]')
  await p.click('[data-a=play][data-id=bubble]')
  await nav(p,'template')
  await nav(p,'params')
  assert.equal(await p.isDisabled('[name=target]'),true)
  assert.equal(await p.isDisabled('[name=item]'),true)
  await nav(p,'home')
  const prompt='做一个泡泡对战，限时45秒，每人一条命'
  await p.fill('#idea',prompt)
  await nav(p,'create')
  const accept=p.getByRole('button',{name:'仅用已覆盖部分创建',exact:true})
  if(await accept.isVisible()){
    assert.match(await p.innerText('#dialog'),/45 秒对战，每人 1 条命/)
    await accept.click()
  }
  assert.deepEqual(await p.evaluate(()=>{const {mode,time,lives}=newest(project());return {mode,time,lives}}),{mode:'bubble',time:45,lives:1})
  await p.click(ui('duel'))
  await running(p)
  await p.keyboard.press('Enter')
  await p.waitForSelector('[data-mode=end]')
  assert.match(await p.innerText('.bbPanel h2'),/青团获胜/)
  async function publish(page,allow) {
    await nav(page,'publish')
    await page.locator('[name=allow]').setChecked(allow)
    await page.check('[name=confirm]')
    await page.click('#publishForm button[type=submit]')
    return page.evaluate(()=>db.releases[0])
  }
  const first=await publish(p,true)
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'thinkbeyond-bubble-'))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  const download=p.waitForEvent('download')
  await nav(p,'export')
  const file=path.join(dir,'island.html')
  await (await download).saveAs(file)
  assert.ok(!fs.readFileSync(file,'utf8').includes(prompt))
  const q=await open(t,file,true)
  assert.deepEqual(await q.evaluate(()=>gift),first)
  await q.tap(ui('single'))
  await running(q)
  await q.tap('.bbP0 .bbDrop')
  await q.waitForFunction(()=>framesSeen.at(-1)?.arena.bubbles.some(b=>b.owner===0))
  await nav(q,'remix')
  await q.fill('#forkidea','换成森林，每人两条命')
  await q.click('#fork button[type=submit]')
  await nav(q,'publish')
  await q.waitForSelector('[data-a="tryRevision"]')
  await nav(q,'tryRevision')
  await running(q)
  await q.tap('.bbP0 .bbDrop')
  await q.waitForFunction(()=>framesSeen.at(-1)?.arena.bubbles.some(b=>b.owner===0))
  await q.waitForFunction(()=>playtested.has(project().versions[0]))
  const second=await publish(q,false)
  assert.deepEqual(second.cfg,{...first.cfg,theme:'wood',lives:2})
  assert.deepEqual(second.line,[{id:first.id,title:first.title,v:1,author:first.author}])
  assert.equal(await q.evaluate(()=>gift.cfg.lives),1)
  assert.deepEqual(await p.evaluate(()=>db.releases[0]),first)
})
