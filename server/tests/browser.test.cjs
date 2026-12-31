'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync, mkdirSync} = require('node:fs')
const {join} = require('node:path')
const {createApp} = require('../main.cjs')
const launch = require('../../work/browser.cjs')
const out = join(__dirname,'../../outputs')
const capture = !!process.env.WEFT_SCREENSHOTS
const click = (p,action) => p.locator('[data-do="'+action+'"]').first().click()
const press = (p,action) => p.locator('[data-a="'+action+'"]').first().click()
const field = (p,name) => p.locator('dialog[open] [name="'+name+'"]')
const save = async p => {
  await p.locator('dialog form button:not([type=button])').click()
  await p.locator('dialog').waitFor({state:'hidden'})
  await p.locator('main[aria-busy]').waitFor({state:'hidden'})
}
async function shot(p,name) {
  if (!capture) return
  mkdirSync(out,{recursive:true})
  await p.screenshot({path:join(out,'ThinkBeyond-'+name+'.png'),animations:'disabled'})
}
async function setup(t,options) {
  const {server,store}=createApp(options)
  await new Promise(r=>server.listen(0,'127.0.0.1',r))
  const url='http://127.0.0.1:'+server.address().port
  const browser=await launch()
  const ctx=await browser.newContext({locale:'zh-CN',viewport:{width:1440,height:960}})
  const errors=[]
  ctx.setDefaultTimeout(5500)
  ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.name)))
  t.after(async()=>{
    await browser.close()
    await new Promise(r=>server.close(r))
    assert.deepEqual(errors,[])
  })
  return {ctx,url,store}
}
async function layout(p,route,width) {
  await p.setViewportSize({width,height:width>800 ? 960:820})
  const broken=await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('main,.wrap.bar,.modelBar,.modelLine,.composer,dialog[open],.head,.title,.metric,.chatBox')].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.className || e.tagName))
  assert.deepEqual(broken,[],route+' width '+width+': '+broken.join(','))
}

test('agent admin edits prompts, previews scoped skills and toggles roles on desktop and phone',async t=>{
  const {ctx,url}=await setup(t,{demo:true})
  const p=await ctx.newPage()
  p.setDefaultTimeout(15000)
  await p.goto(url+'/admin')
  await p.click('#access button')
  await p.click('nav a[href="#agents"]')
  const form=p.locator('#agentSettings')
  await form.waitFor()
  await layout(p,'agents',1440)
  const soul='测试负责人优先保留旧作品，严格按照任务要求进行验证。'
  await form.locator('[name=soul]').fill(soul)
  await form.locator('button[type=submit]').click()
  await p.getByText('主要负责人配置已更新').waitFor()
  await p.reload()
  assert.equal(await form.locator('[name=soul]').inputValue(),soul)
  await form.locator('[name=soul]').fill(soul+'未保存')
  const action=(what,id)=>p.locator('[data-do="agent-'+what+'"][data-id="'+id+'"]')
  assert.equal(await action('role-toggle','lead').count(),0)
  const custom='模拟指引，若存在会影响核心玩法的选择就请创作者确认。'
  await action('lead-skill','clarify').click()
  await field(p,'instructions').fill(custom)
  await save(p)
  await action('preview','lead').click()
  await p.locator('dialog').getByText(/模拟指引/).waitFor()
  await click(p,'close')
  await action('role-edit','vfx').click()
  assert.ok((await field(p,'defaultPrompt').inputValue()).length>20)
  await field(p,'name').fill('模拟特效师')
  await save(p)
  await p.getByText('模拟特效师',{exact:true}).waitFor()
  const skill=action('skill-toggle','ue-vfx')
  assert.equal(await skill.innerText(),'启用')
  await skill.click()
  await save(p)
  assert.equal(await skill.innerText(),'停用')
  await action('preview','vfx').click()
  await p.locator('dialog').getByText(/Unreal VFX Skill/).waitFor()
  await click(p,'close')
  await layout(p,'agents',375)
  await action('lead-skill','clarify').click()
  assert.equal(await field(p,'instructions').inputValue(),custom)
  await field(p,'enabled').uncheck()
  await save(p)
  const toggle=action('role-toggle','vfx')
  await toggle.click()
  await save(p)
  assert.equal(await toggle.innerText(),'启用')
  assert.equal(await action('preview','vfx').count(),0)
  assert.equal(await form.locator('[name=soul]').inputValue(),soul+'未保存')
  await click(p,'agent-discard')
  await save(p)
  assert.equal(await form.locator('[name=soul]').inputValue(),soul)
  await click(p,'agent-role-new')
  await field(p,'id').fill('level-design')
  await field(p,'name').fill('模拟关卡设计师')
  await field(p,'description').fill('为模拟关卡设计路线和挑战。')
  await field(p,'soul').fill(soul)
  await field(p,'defaultPrompt').fill(soul+'只使用虚构数据。')
  await layout(p,'agent-role-new',375)
  await save(p)
  await action('preview','lead').click()
  await p.locator('dialog').getByText(/模拟关卡设计师/).waitFor()
  assert.ok(!(await p.locator('dialog').innerText()).includes(custom))
  await layout(p,'agent-lead-preview',375)
})

test('demo UI: dashboard, settings, users, points, filters and routing on desktop and phone', async t=>{
  const {ctx,url,store}=await setup(t,{demo:true})
  const p=await ctx.newPage()
  await p.goto(url+'/admin')
  await p.click('#access button')
  await p.waitForSelector('.plot svg')
  await shot(p,'Admin')
  await p.click('[data-do="period"][data-id="30"]')
  await p.waitForSelector('[data-day="29"]')
  await click(p,'detail')
  assert.equal(await p.locator('dialog dl').count(),1)
  await click(p,'close')
  for(const k of ['overview','models','channels','users','ledger','jobs','costs','audit','settings']){
    await p.goto(url+'/admin#'+k)
    await p.waitForSelector('main .title')
    await p.waitForSelector('nav .active[href="#'+k+'"]',{state:'attached'})
    for(const w of [320,390,768,1024,1440])await layout(p,k,w)
    if(k==='models'){
      await shot(p,'Pricing')
      await click(p,'purchase')
      for (const [key,value] of Object.entries({input:'10',output:'40',read:'2',note:'演示合同'})) {
        await field(p,key).fill(value)
      }
      await layout(p,'purchase',320)
      await p.click('dialog .primary')
      await p.waitForSelector('dialog dd:has-text("0.04 CNY")')
      await save(p)
      assert.equal(store.one('SELECT count(*) n FROM purchase_prices').n,1)
      await layout(p,'purchase',1440)
      await click(p,'model')
      await field(p,'name').fill('演示测试')
      await field(p,'upstream').fill('test-v1')
      await field(p,'price').fill('15')
      await field(p,'enabled').check()
      await save(p)
      assert.equal(store.models().length,3)
      await click(p,'probe')
      await save(p)
      await p.locator('nav a[href="#channels"]').click()
      await p.locator('.diagnostics').waitFor()
      assert.match(await p.locator('.diagnostics').innerText(), /规则校验 通过/)
      for (const enabled of [false,true]) {
        await click(p,'channel-state')
        await save(p)
        assert.equal(store.channelState('sandbox').enabled,enabled)
      }
      await p.locator('nav a[href="#models"]').click()
      await click(p,'toggle')
      await save(p)
      assert.equal(store.model(1).enabled,0)
      await click(p,'toggle')
      await save(p)
      await click(p,'importModels')
      await click(p,'read-directory')
      await p.waitForSelector('#candidates label')
      await field(p,'filter').fill('story')
      await field(p,'candidate').check()
      await field(p,'manual').fill('demo-light,manual-id')
      await layout(p,'directory',320)
      await p.click('dialog .primary')
      await p.waitForSelector('dialog p:has-text("跳过 1 个")')
      await field(p,'name0').fill('幻想故事')
      await save(p)
      assert.equal(store.models().find(m=>m.name==='幻想故事').enabled,0)
      assert.equal(store.models().length,5)
      await layout(p,'models',1440)
    }
    if(k==='costs'){
      await p.selectOption('#search [name=type]','probe')
      await p.click('#search .primary')
      await p.waitForSelector('main:not([aria-busy]) tbody tr:has-text("渠道测试")')
      assert.equal(await p.locator('tbody tr:not(:has-text("渠道测试"))').count(),0)
      await click(p,'callDetail')
      await p.waitForSelector('dialog dt:has-text("合同计价模型")')
      await layout(p,'cost detail',320)
      await click(p,'close')
      const [download]=await Promise.all([p.waitForEvent('download'),click(p,'exportCosts')])
      const csv=readFileSync(await download.path(),'utf8')
      assert.match(csv,/"probe"/)
      assert.doesNotMatch(csv,/"create"|"edit"|"remix"/)
      await layout(p,'costs',1440)
    }
    if(k==='users'){
      await click(p,'create-user')
      await field(p,'name').fill('模拟创作者')
      await field(p,'password').fill('fictional-example')
      await field(p,'gift').fill('13')
      await save(p)
      await click(p,'adjust')
      await field(p,'delta').fill('-5')
      await field(p,'note').fill('演示调整')
      await save(p)
      await click(p,'status')
      await save(p)
      const r=store.one('SELECT balance,enabled FROM accounts WHERE name=?','模拟创作者')
      assert.equal(r.enabled,0)
      assert.equal(r.balance,8)
    }
    if(k==='ledger'){
      await p.fill('[name=q]','模拟创作者')
      await p.click('#search .primary')
      await p.waitForSelector('.pager:has-text("共 2 条")')
      const [dl]=await Promise.all([p.waitForEvent('download'),click(p,'csv')])
      assert.ok(dl.suggestedFilename().endsWith('.csv'))
    }
    if(k==='jobs'){
      await p.click('[data-do=page][data-id="2"]')
      await p.waitForSelector('.pager:has-text("2 /")')
    }
    if(k==='settings'){
      await p.fill('[name=daily]','20')
      await p.click('#settings .primary')
      await p.waitForSelector('#toast:has-text("运营设置已更新")')
      assert.equal(store.config().daily,20)
    }
  }
  await click(p,'logout')
  await p.waitForSelector('#access')
})

test('admin cannot export or page through old rows while a filter is loading', async t=>{
  const {ctx,url}=await setup(t,{demo:true})
  const p=await ctx.newPage()
  await p.goto(url+'/admin#jobs')
  await p.click('#access button')
  await p.click('[data-do=page][data-id="2"]')
  await p.waitForSelector('.pager:has-text("2 /")')

  const pending=Promise.withResolvers()
  await p.route('**/api/admin/jobs?*',async route=>{
    await pending.promise
    await route.continue()
  },{times:1})
  try {
    await p.selectOption('#search [name=filter]','failed')
    const [request]=await Promise.all([p.waitForRequest('**/api/admin/jobs?*'),p.click('#search .primary')])
    const params=new URL(request.url()).searchParams
    assert.equal(params.get('page'),'1')
    assert.equal(params.get('filter'),'failed')
    assert.equal(await p.locator('[data-do=csv]').isDisabled(),true)
    assert.equal(await p.locator('.pager button:enabled').count(),0)
    assert.equal(await p.locator('[data-do=detail]:enabled').count(),0)
  } finally { pending.resolve() }
  await p.waitForSelector('.pager:has-text("1 /")')
  assert.equal(await p.locator('#search [name=filter]').inputValue(),'failed')
  assert.ok(await p.locator('tbody tr').count()>0)
  assert.equal(await p.locator('tbody tr:not(:has(.pill.bad))').count(),0)
  const [download]=await Promise.all([p.waitForEvent('download'),click(p,'csv')])
  assert.ok(download.suggestedFilename().endsWith('-1.csv'))
  await p.click('nav a[href="#ledger"]')
  await p.waitForSelector('main h1:has-text("积分流水")')
  assert.equal(await p.locator('#search [name=filter]').inputValue(),'')
  assert.equal(await p.locator('.pager button').first().isDisabled(),true)
})

test('home model menu stays centered, filters long names, and preserves input when the service pauses',async t=>{
  const {ctx,url,store}=await setup(t,{demo:true})
  for(let i=1;i<=5;i++)store.saveModel({name:'测试创作模型'+i+'甲'.repeat(20),channel:'sandbox',upstream:'fictional-'+i,
    price:100000,enabled:true,description:'模拟用途说明'.repeat(12)},1)
  const p=await ctx.newPage()
  await p.goto(url)
  await p.fill('#idea','森林寻宝')
  await p.selectOption('#mode','tap')
  for(const width of [320,390,600,601,768,1280]){
    await p.setViewportSize({width,height:width===320?568:760})
    await p.click('.modelTrigger')
    await p.fill('.modelPopup input','不存在的示例')
    assert.ok(await p.isVisible('.noModels'))
    await p.fill('.modelPopup input','模型5')
    assert.equal(await p.locator('#homeModels [data-model]:visible').count(),1)
    const menu=await p.locator('.modelPopup').boundingBox()
    assert.ok(menu.x>=0&&menu.y>=0&&menu.y+menu.height<=(width===320?568:760)&&Math.abs(menu.x+menu.width/2-width/2)<1)
    await p.keyboard.press('ArrowDown')
    await p.keyboard.press('Enter')
    await layout(p,'long model',width)
    const trigger=await p.locator('.modelTrigger').boundingBox()
    assert.ok(Math.abs(trigger.x+trigger.width/2-width/2)<1)
    assert.equal(await p.inputValue('#idea'),'森林寻宝')
    assert.equal(await p.inputValue('#mode'),'tap')
  }
  await p.click('.modelTrigger')
  await p.click('#idea')
  assert.equal(await p.getAttribute('.modelTrigger','aria-expanded'),'false')
  store.updateSettings(1,{...store.config(),registration:true,online:false})
  await p.reload()
  await p.click('.modelTrigger')
  assert.equal(await p.locator('#homeModels button[data-model]:disabled').count(),7)
  assert.ok(await p.isEnabled('#homeModels [data-model=""]'))
  assert.match(await p.innerText('.modelHeading'),/服务暂停/)
})

test('generation progress keeps the local sample playable and ignores a stopped request',async t=>{
  const {ctx,url,store}=await setup(t,{demo:true})
  const p=await ctx.newPage()
  await p.goto(url)
  await press(p,'account')
  await p.click('#accountForm button')
  await p.waitForSelector('.accountBtn span')
  await p.click('.modelTrigger')
  await p.click('#homeModels [data-model="1"]')
  await p.fill('#idea','森林寻宝，点击 12 只萤火虫，限时 30 秒')
  const pending=Promise.withResolvers(), sent=Promise.withResolvers()
  let requests=0,reads=0
  await p.route('**/api/progress?*',route=>{
    reads++
    return route.fulfill({json:{status:'pending'}})
  })
  await p.route('**/api/generate',async route=>{
    requests++
    sent.resolve()
    await pending.promise
    await route.abort().catch(()=>{})
  })
  const before=store.account(1).balance
  try{
    await press(p,'create')
    await sent.promise
    await p.waitForSelector('.liveStatus:has-text("服务已受理")')
    await p.waitForSelector('.liveBadge:has-text("本地试样")')
    assert.equal(await p.textContent('#score'),'0 / 12')
    await p.click('[data-live=pause]')
    await p.click('[data-live=try]')
    await p.waitForSelector('#board[data-state=run]')
    await p.click('[data-live=stop]')
    assert.equal(await p.locator('.liveHome').count(),0)
    assert.equal(await p.evaluate(()=>db.projects.length),0)
    assert.match(await p.inputValue('#idea'),/12/)
    assert.ok(reads>0)
    assert.equal(requests,1)
    assert.equal(store.account(1).balance,before)
  }finally{pending.resolve()}
})

test('a paid result must reach the preview before its receipt can be saved',async t=>{
  const {ctx,url}=await setup(t,{demo:true})
  const p=await ctx.newPage()
  await p.goto(url)
  await press(p,'account')
  await p.click('#accountForm button')
  await p.waitForSelector('.accountBtn span')
  await p.click('.modelTrigger')
  await p.click('#homeModels [data-model="1"]')
  await p.fill('#idea','森林寻宝，点击 12 只萤火虫')
  await p.evaluate(()=>{
    window.originalDecode=Image.prototype.decode
    Image.prototype.decode=async()=>{throw new Error('simulated image failure')}
  })
  await press(p,'create')
  await p.waitForSelector('.liveStatus:has-text("未能载入")')
  assert.match(await p.innerText('.liveCost'),/已结算/)
  assert.ok(await p.isDisabled('[data-live=apply]'))
  await p.dispatchEvent('[data-live=apply]','click')
  assert.equal(await p.evaluate(()=>db.projects.length),0)
  await p.click('[data-live=discard]')
  await p.evaluate(()=>{Image.prototype.decode=window.originalDecode})
  await press(p,'create')
  await p.click('[data-live=apply]')
  await p.waitForSelector('.receipt')

  // Hold the final image until after Stop. The local sample can still be kept.
  await p.route('**/api/generate',async route=>{
    const response=await route.fetch()
    const result=await response.json()
    result.cfg.theme='sea'
    result.cfg.target=8
    await route.fulfill({response,json:result})
  })
  await p.evaluate(()=>{
    Image.prototype.decode=()=>new Promise(resolve=>{window.finishDecode=resolve})
  })
  await p.selectOption('.modelSelector','1')
  await p.fill('#say','目标改为 10 只萤火虫')
  await press(p,'send')
  await p.waitForFunction(()=>!!window.finishDecode)
  await p.click('[data-live=stop]')
  await p.evaluate(()=>window.finishDecode())
  await p.click('[data-live=apply]')
  assert.equal(await p.evaluate(()=>newest(project()).target),10)
  assert.equal(await p.evaluate(()=>project().versions[0].receipt),'')
})

test('creator chooses model through login, updates and remixes with server prices, gets a clean export',async t=>{
  const {ctx,url,store}=await setup(t,{demo:true})
  const p=await ctx.newPage()
  await p.goto(url)
  await p.waitForSelector('.modelTrigger')
  for(const w of [320,360,390,430,501,768,980,1440])await layout(p,'guest',w)
  await p.fill('#idea','森林寻宝，点击 12 只萤火虫')
  await p.click('.modelTrigger')
  await p.keyboard.press('ArrowDown')
  await p.keyboard.press('Enter')
  assert.match(await p.innerText('.modelTrigger'),/轻量版/)
  await press(p,'create')
  await p.click('#accountForm button')
  await p.waitForSelector('.accountBtn span')
  assert.equal(await p.inputValue('#idea'),'森林寻宝，点击 12 只萤火虫')
  await shot(p,'Create')
  const model=store.model(1)
  store.saveModel({...model,price:3,enabled:true},1)
  await press(p,'create')
  await p.waitForSelector('#err:has-text("价格已变动")')
  assert.equal(store.account(1).balance,120)
  assert.match(await p.innerText('.modelNote'),/3 积分/)
  await press(p,'create')
  await p.click('[data-live=apply]')
  await p.waitForSelector('.receipt:has-text("3 积分")')
  assert.equal(store.account(1).balance,117)
  await p.selectOption('.modelSelector','2')
  await p.fill('#say','挖土引水，帮小水獭泡温泉')
  await press(p,'send')
  await p.waitForSelector('#err:has-text("挖土引水使用本地规则")')
  await p.fill('#say','做一个双人对战游戏')
  await press(p,'send')
  await p.waitForSelector('#err:has-text("双人对战使用本地规则")')
  const submitted=[]
  p.on('request',req=>{if(req.url().endsWith('/generate'))submitted.push(req.method())})
  for(const text of ['横版跳跃，收集星星','霓虹城市躲机关','森林双人闯关，60 秒过两关，5 条命']){
    await p.fill('#say',text)
    await press(p,'send')
    await p.waitForSelector('#err:has-text("横版闯关使用本地规则")')
    assert.equal(await p.evaluate(()=>project().versions.length),1)
  }
  await p.fill('#say','双人羽毛球，先得 7 分获胜')
  await press(p,'send')
  await p.waitForSelector('#err:has-text("羽毛球使用本地规则")')
  assert.deepEqual(submitted,[])
  assert.equal(store.account(1).balance,117)
  await p.fill('#say','点亮两座灯塔后出现救援船')
  await press(p,'send')
  await p.waitForSelector('#err:has-text("互动场景使用本地规则")')
  assert.equal(store.account(1).balance,117)
  assert.equal(await p.evaluate(()=>project().versions.length),1)
  await p.fill('#say','改成深海收集 6 个宝石，速度慢一点')
  await press(p,'send')
  await p.click('[data-live=apply]')
  await p.waitForSelector('.receipt:has-text("8 积分")')
  assert.equal(store.account(1).balance,109)
  await shot(p,'Studio')
  for(const w of [320,360,390,430,501,768,980,1440])await layout(p,'studio',w)
  await press(p,'run')
  await p.waitForSelector('#board[data-state=run]')
  await p.keyboard.press('ArrowRight')
  await press(p,'pause')
  await press(p,'exitGame')
  await press(p,'publish')
  await p.check('input[name="confirm"]')
  await p.click('#publishForm button[type=submit]')
  const [download]=await Promise.all([p.waitForEvent('download'),press(p,'export')])
  const html=readFileSync(await download.path(),'utf8')
  assert.ok(!html.includes('改成深海收集 6 个宝石')&&!html.includes('演示管理员')&&!html.includes('data-service="yes"'))
  await press(p,'cancel')
  await press(p,'mine')
  await press(p,'account')
  await p.waitForSelector('.wallet')
  await press(p,'ledgerList')
  await p.waitForSelector('dialog .listing:has-text("余额 109")')
  await press(p,'historyList')
  await press(p,'recover')
  await p.waitForSelector('.receipt:has-text("免费另存")')
  assert.equal(store.account(1).balance,109)
  await press(p,'mine')
  await press(p,'discover')
  await p.click('[data-a=play][data-id=sky]')
  await press(p,'exitGame')
  await press(p,'remix')
  await p.selectOption('#fork .modelSelector','1')
  await p.fill('#forkidea','改成森林寻宝，点击 4 只萤火虫')
  await p.click('#fork button[type=submit]')
  await p.waitForSelector('.studio .source')
  assert.equal(store.account(1).balance,106)
})

test('review UI: private submission, rejection, new snapshot, playable link, report and removal',async t=>{
  const {ctx,url}=await setup(t,{demo:true})
  ctx.setDefaultTimeout(25000)
  const p=await ctx.newPage()
  await p.goto(url)
  await press(p,'account')
  await p.click('#accountForm button')
  await p.waitForSelector('.accountBtn span')
  await p.fill('#idea','云海中收集 8 封信，限时 40 秒')
  await press(p,'create')
  await press(p,'run')
  await p.waitForSelector('#board[data-state=run]')
  await p.keyboard.press('ArrowRight')
  await p.locator('[data-a=pause]').first().evaluate(button=>{if(!button.hidden)button.click()})
  await press(p,'exitGame')
  async function submit(title,listed=false){
    await press(p,'publish')
    await p.fill('#publishForm [name=title]',title)
    await p.check('#publishForm [name=allow]')
    await p.check('#publishForm [name=confirm]')
    await p.click('#publishForm button[type=submit]')
    await press(p,'review')
    await p.fill('#reviewForm [name=author]','测试公开署名')
    assert.equal(await p.isChecked('#reviewForm [name=listed]'),false)
    if(listed)await p.check('#reviewForm [name=listed]')
    await p.click('#reviewForm button[type=submit]')
    await p.waitForSelector('.reviewState.pending')
    assert.equal(await p.locator('.reviewRow a').count(),0)
  }
  await submit('星际邮局')
  const admin=await ctx.newPage()
  await admin.goto(url+'/admin#reviews')
  await click(admin,'review')
  const preview=await ctx.newPage()
  await preview.goto(url+await admin.getAttribute('.trial','href'))
  await preview.waitForSelector('#board')
  assert.equal(await preview.textContent('.meta h1'),'星际邮局')
  await preview.close()
  await admin.selectOption('dialog [name=action]','reject')
  await field(admin,'reason').fill('请写清收集目标')
  await save(admin)
  await p.click('.reviewSheet [data-a=reviews]')
  await p.waitForSelector('.reviewRow .reason:has-text("请写清收集目标")')
  await press(p,'cancel')
  await submit('收集八封信',true)
  await click(admin,'refresh')
  await admin.waitForSelector('tbody .pill.wait')
  await admin.locator('main[aria-busy]').waitFor({state:'hidden'})
  await click(admin,'review')
  await admin.waitForSelector('dialog:has-text("公开上架")')
  await admin.selectOption('dialog [name=action]','approve')
  await save(admin)
  await press(p,'cancel')
  await press(p,'mine')
  await press(p,'reviews')
  const share=await p.locator('.reviewRow a').getAttribute('href')
  assert.match(share,/^\/play\/shared-/)
  await layout(p,'review',360)
  await layout(admin,'queue',390)
  const visitor=await ctx.browser().newPage({viewport:{width:360,height:800},hasTouch:true})
  await visitor.goto(url)
  await visitor.waitForSelector('.platformShelf .card:has-text("收集八封信")')
  await layout(visitor,'platform home',360)
  await visitor.tap('.platformShelf [data-a=discover]')
  await visitor.waitForSelector('.platformShelf [data-refresh]')
  await visitor.waitForSelector('.platformShelf .card')
  assert.equal(await visitor.getAttribute('.platformShelf .card','href'),share)
  await layout(visitor,'platform discovery',360)
  await visitor.tap('.platformShelf .card')
  await visitor.waitForSelector('#board')
  assert.equal(await visitor.textContent('.meta h1'),'收集八封信')
  const player=await ctx.newPage()
  await player.goto(url+share)
  await press(player,'exitGame')
  assert.equal(await player.textContent('.meta h1'),'收集八封信')
  assert.match(await player.textContent('.meta .by'),/测试公开署名/)
  await press(player,'report')
  await player.fill('#reviewForm textarea','请复查本版本的作品署名')
  await player.click('#reviewForm button[type=submit]')
  await player.waitForSelector('#notice:has-text("已提交举报")')
  await admin.selectOption('#search [name=filter]','reported')
  await admin.click('#search .primary')
  await click(admin,'reports')
  await admin.waitForSelector('.complaint:has-text("请复查本版本的作品署名")')
  await admin.click('dialog [data-do=review]')
  await field(admin,'reason').fill('请核对署名后再送审')
  await save(admin)
  assert.equal((await player.goto(url+share)).status(),404)
  await visitor.route('**/api/v1/catalog*',route=>route.abort())
  await visitor.goto(url)
  await visitor.waitForSelector('.shelfNotice button:has-text("重试")')
  assert.ok(await visitor.locator('#idea').isVisible())
  await visitor.unroute('**/api/v1/catalog*')
  await visitor.tap('.shelfNotice button')
  await visitor.waitForSelector('.shelfNotice:has-text("还没有公开上架")')
  assert.equal(await visitor.locator('.platformShelf .card').count(),0)
  await visitor.close()
  await p.click('.reviewSheet [data-a=reviews]')
  await p.waitForSelector('.reviewState.removed')
  assert.equal(await p.locator('.reviewRow a').count(),0)
})

test('live UI with a virtual provider: first run, new creator, quota grant, usage and administrator scope',async t=>{
  let served
  const {ctx,url}=await setup(t,{env:{WEFT_DEEPSEEK_KEY:'fictional-example'},send:async(url,req)=>{
    served=JSON.parse(req.body).model
    return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(
      {theme:'sea',mode:'tap',time:60,target:6,item:'gem',speed:2,lives:4}
    )}}],usage:{prompt_tokens:11,completion_tokens:7}})
  }})
  const p=await ctx.newPage()
  await p.goto(url+'/admin')
  await p.fill('input[name=name]','示例运营')
  await p.fill('input[name=password]','demo-admin-only')
  await p.click('#access button')
  await p.waitForSelector('.metrics')
  await p.click('[href="#settings"]')
  await p.fill('input[name=gift]','20')
  await p.click('#settings button')
  await p.waitForSelector('#toast:has-text("运营设置已更新")')
  await click(p,'logout')
  await p.waitForSelector('#access')
  await p.goto(url)
  await press(p,'account')
  await press(p,'register')
  await p.fill('input[name=name]','用户示例')
  await p.fill('input[name=password]','demo-creator-only')
  await p.click('#accountForm .primary')
  await p.waitForSelector('.accountBtn:has-text("20 积分")')
  await p.click('.modelTrigger')
  await p.click('#homeModels [data-model="3"]')
  await p.fill('#idea','水底探宝一分钟')
  await press(p,'create')
  await p.click('[data-live=apply]')
  await p.waitForSelector('.receipt:has-text("8 积分")')
  assert.equal(served,'deepseek-v4-pro')
  await p.goto(url+'/admin')
  await p.waitForSelector('h1:has-text("需要管理员权限")')
})

test('water creation and remix use local rules without a model request',async t=>{
  const {ctx,url,store}=await setup(t,{demo:true})
  const p=await ctx.newPage()
  let requests=0
  p.on('request',request=>{if(request.url()===url+'/api/generate')requests++})
  await p.goto(url)
  await press(p,'account')
  await p.click('#accountForm button')
  await p.waitForSelector('.accountBtn span')
  const balance=store.account(1).balance
  await p.click('.modelTrigger')
  await p.click('#homeModels [data-model="1"]')
  await press(p,'waterHint')
  await press(p,'create')
  await p.waitForSelector('#err:has-text("挖土引水使用本地规则")')
  await p.click('.modelTrigger')
  await p.click('#homeModels [data-model=""]')
  await press(p,'create')
  await p.waitForSelector('.studio')
  assert.equal(await p.evaluate(()=>newest(project()).mode),'water')

  await press(p,'home')
  await p.click('[data-a=play][data-id=spring]')
  await press(p,'exitGame')
  await press(p,'remix')
  await p.selectOption('#fork .modelSelector','1')
  await p.fill('#forkidea','目标改为 20 滴')
  await p.click('#fork button[type=submit]')
  await p.waitForSelector('#fork #err:has-text("挖土引水使用本地规则")')
  await p.selectOption('#fork .modelSelector','')
  await p.click('#fork button[type=submit]')
  await p.waitForSelector('.studio .source')
  assert.equal(await p.evaluate(()=>newest(project()).target),20)
  assert.equal(requests,0)
  assert.equal(store.account(1).balance,balance)
})

test('admin layout separates sections, fits narrow screens and keeps update controls usable', async t => {
  const {ctx, url} = await setup(t, {demo:true});
  const page = await ctx.newPage();
  // The PHP distribution exposes an extra menu entry. Keep the demo offline.
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/admin/updates') {
      return route.fulfill({json:{
        build:{revision:201, sha:'1'.repeat(40)}, automatic:false, proxy:{host:'', port:'', protocol:'HTTP'}
      }});
    }
    if (path !== '/api/demo' && path !== '/api/catalog') return route.continue();
    const response = await route.fetch();
    return route.fulfill({response, json:{...await response.json(), updates:true}});
  });
  await page.goto(url + '/admin');
  await page.click('#access button');
  await page.waitForSelector('.plot svg');
  const routes = await page.locator('nav a').evaluateAll(links => links.map(a => a.hash.slice(1)));
  assert.ok(routes.includes('updates') && routes.includes('settings'));
  for (const route of routes) {
    await page.setViewportSize({width:1440, height:800});
    await page.goto(url + '/admin#' + route);
    await page.locator('nav .active[href="#' + route + '"]').waitFor({state:'attached'});
    await page.waitForSelector('main:not([aria-busy]) .title, main:not([aria-busy]) > .empty');
    assert.equal(await page.locator('main .title').count(), 1, 'missing title for ' + route);
    for (const width of [1440, 1024, 768, 390, 320]) {
      await page.setViewportSize({width, height:800});
      const problems = await page.evaluate(() => {
        const main = document.querySelector('main'), errors = [];
        const sections = Array.from(main.children, node => node.getBoundingClientRect()).filter(b => b.height);
        for (let i = 1; i < sections.length; i++) {
          const a = sections[i-1], b = sections[i];
          if (Math.max(b.top - a.bottom, b.left - a.right) < 11.5) errors.push('adjacent sections ' + i);
        }
        for (const el of document.querySelectorAll('html, main, .title, .tools, .panel, .metric, .pager, .channel, .settings label, .proxy-endpoint, .proxy-login')) {
          if (el.clientWidth && el.scrollWidth > el.clientWidth + 2 && !el.closest('.scroll')) {
            errors.push('overflow ' + (el.className || el.tagName));
          }
        }
        for (const el of document.querySelectorAll('.title .btn, #search input, #search select, #search .btn, .settings .btn')) {
          if (el.offsetHeight && el.offsetHeight < (innerWidth <= 600 ? 42 : 38)) errors.push('short control');
        }
        const settings = document.querySelector('#settings');
        if (settings && innerWidth >= 1280) {
          const headings = settings.querySelectorAll('h2');
          if (headings[0].offsetTop !== headings[1].offsetTop) errors.push('settings columns');
        }
        const channel = document.querySelector('.channel:only-child');
        if (channel && channel.clientWidth > 680) errors.push('stretched channel');
        return errors;
      });
      assert.deepEqual(problems, [], route + ' at ' + width + ': ' + problems.join(', '));
    }
    if (route === 'models') {
      await page.getByRole('button', {name:'新增模型'}).click();
      const modal = page.locator('dialog[open]');
      await modal.waitFor();
      assert.ok(await modal.evaluate(d => d.scrollWidth <= d.clientWidth + 2 && d.offsetWidth <= innerWidth));
      await page.keyboard.press('Escape');
      await modal.waitFor({state:'hidden'});
    }
  }
});
