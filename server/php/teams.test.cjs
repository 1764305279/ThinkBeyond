'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {randomUUID} = require('node:crypto')
const {lab} = require('./lab.cjs')
const launch = require('../../work/browser.cjs')

test('PHP admin saves budgets and risk settings and enables a team for the editor', async t => {
  const {php, serve, query} = await lab(t)
  const demo = {TB_DEMO:'1', TB_DB_NAME:'tb_demo_test'}
  php(['server/php/install.php'], demo)
  const {origin} = await serve(demo)
  const browser = await launch()
  t.after(() => browser.close())
  const p = await browser.newPage()
  p.setDefaultTimeout(15000)
  await p.goto(origin+'/admin#agents')
  await p.click('#access button')
  await p.click('[data-do=agent-team-new]')
  assert.equal(await p.locator('nav a[href="#budgets"], nav a[href="#risk"]').count(), 2)
  const form = p.locator('dialog[open] form')
  await form.locator('[name=name]').fill('森林协作组')
  await form.locator('[name=role0]').selectOption('game-designer')
  await form.locator('[name=role1]').selectOption('vfx')
  await form.locator('button.primary').click()
  await p.locator('.agentRow h3').filter({hasText:'森林协作组'}).waitFor()

  const save = async values => {
    for (const [key,value] of Object.entries(values)) await form.locator('[name="'+key+'"]').fill(value)
    await form.locator('button.primary').click()
    await p.locator('dialog').waitFor({state:'hidden'})
  }
  await p.click('nav a[href="#budgets"]')
  await p.click('[data-do=newBudget]')
  await save({single:'1',account:'5',day:'20',month:'100','limit-sandbox':'10',note:'测试渠道预算'})
  await p.locator('h2').filter({hasText:'CNY · #1'}).waitFor()
  await p.click('nav a[href="#risk"]')
  await p.click('[data-do=cooldown]')
  await save({threshold:'5',cooldown:'4',note:'测试冷却设置'})
  await p.locator('#risk-groups').filter({hasText:'5 次用途无关，冷却 4 分钟'}).waitFor()
  const requests = []
  p.on('request', req => {
    if (req.url() === origin+'/api/generate') requests.push(req.postDataJSON())
  })
  await p.goto(origin+'/#create')
  await p.waitForSelector('.accountBtn span')
  await p.click('.modelTrigger')
  assert.equal(await p.locator('#homeTeams [data-team]').count(), 1)
  assert.doesNotMatch(await p.innerText('.composer'), /本地规则|自动玩法|轻量版|进阶版/)
  await p.click('#homeTeams [data-team]')
  await p.fill('#idea','森林中点击 8 只萤火虫，帮新手平衡难度')
  await p.click('[data-a=create]')
  await p.locator('.receipt').filter({hasText:'森林协作组'}).waitFor()
  await p.fill('#say','限时 60 秒，目标改为 6 个')
  await p.click('[data-a=send]')
  await p.waitForFunction(() => newest(project()).target === 6)
  assert.equal(requests.length, 1)
  assert.ok(requests[0].team && !('model' in requests[0]))
  assert.deepEqual(JSON.parse(query('SELECT agent_role FROM calls ORDER BY attempt', demo)),
    [['game-designer'],['vfx'],['lead']])
  assert.equal(query("SELECT COUNT(*) FROM ledger WHERE kind='generate'", demo),'[[1]]')
})

test('PHP teams expose only usable quotes, run the saved order and bill the creator once', async t => {
  const {php, serve, query} = await lab(t)
  const demo = {TB_DEMO:'1', TB_DB_NAME:'tb_demo_test'}
  php(['server/php/install.php'], demo)
  const {api} = await serve(demo)
  const rows = sql => JSON.parse(query(sql, demo))
  const config = () => api('admin/agents')
  const catalog = () => api('catalog')
  const save = (body, status) => api('admin/agents/team', body, status)
  const creator = {name:'团队测试创作者', password:randomUUID()}
  await save({}, 401)
  const {models} = await api('demo', {})
  await api('admin/create-user', {...creator, gift:50})
  const {teamModels, roles} = await config()
  const model = teamModels.find(m => m.id === models[0].id)
  assert.equal(model.price, models[0].price)
  const draft = {name:'森林测试组', description:'按顺序协作', model:model.id,
    roles:['vfx','game-designer'], enabled:false}
  const listed = async () => (await catalog()).teams.filter(team => team.name === draft.name)
  const saved = async () => (await config()).teams.find(team => team.name === draft.name)
  for (const invalid of [[], ['lead'], ['vfx','vfx'], ['missing-role']]) {
    await save({...draft, roles:invalid}, 400)
  }
  await save(draft)
  assert.deepEqual(await listed(), [])
  const disabled = await saved()
  await save({...disabled, enabled:true})
  await save({...disabled, enabled:true}, 409)
  const [old] = await listed()
  assert.deepEqual(Object.keys(old).sort(), ['description','id','members','name','price','revision'])
  assert.deepEqual(old.members, [...draft.roles, 'lead'].map(id => roles.find(r => r.id === id).name))
  assert.equal(old.price, model.price)
  await save({...await saved(), description:'修订后的说明', enabled:true})
  await api('logout', {})
  const {user, teams} = await api('login', creator)
  const team = teams.find(row => row.id === old.id)
  assert.notEqual(team.revision, old.revision)
  await save(draft, 403)

  const base = {theme:'sky',mode:'collect',item:'star',time:45,target:10,speed:2,lives:3}
  const order = {owner:user.id, team:team.id, revision:team.revision, request:randomUUID(),
    kind:'create', base, forced:'', prompt:'森林中点击 8 只萤火虫，帮新手平衡难度'}
  const generate = (patch, status) => api('generate', {...order, request:randomUUID(), ...patch}, status)
  await generate({model:model.id}, 400)
  assert.equal((await generate({revision:old.revision}, 409)).code, 'stale')
  const local = await generate({kind:'edit', prompt:'限时 60 秒，目标改为 6 个'})
  assert.equal(local.status, 'local')
  assert.deepEqual(local.cfg, {...base, time:60, target:6})
  assert.deepEqual(rows('SELECT COUNT(*) FROM jobs'), [[0]])
  assert.deepEqual(rows('SELECT COUNT(*) FROM calls'), [[0]])
  assert.equal((await catalog()).user.balance, user.balance)

  const result = await api('generate', order)
  assert.equal(result.status, 'success')
  assert.equal(result.name, team.name)
  assert.equal(result.cfg.mode, 'tap')
  assert.equal(result.cfg.target, 8)
  assert.equal(result.user.balance, user.balance - model.price)
  assert.equal(result.user.held, 0)
  assert.deepEqual(rows('SELECT id,team,team_revision,model FROM jobs'),
    [[result.id, team.id, team.revision, model.id]])
  // The simulator cannot propose a change without a concrete rule. A failed stage
  // stops the team and replaying it must neither call the next member nor charge.
  const failed = {...order, request:randomUUID(), kind:'edit', prompt:'帮新手平衡难度'}
  await api('generate', failed, 422)
  const receipt = await api('generate', failed)
  assert.equal(receipt.status, 'failed')
  assert.equal(receipt.user.balance, result.user.balance)
  assert.equal(receipt.user.held, 0)
  assert.deepEqual(rows('SELECT agent_role,status FROM calls WHERE job='+receipt.id), [['vfx','failed']])

  await api('logout', {})
  await api('demo', {})
  const {id, revision} = roles.find(role => role.id === 'vfx')
  await api('admin/agents/role-status', {id, revision, enabled:false})
  await api('logout', {})
  await api('login', creator)
  assert.deepEqual(await listed(), [])
  await generate({}, 409)
  assert.deepEqual(await api('generate', order), result)
  await api('generate', {...order, team:team.id+1}, 409)
  assert.deepEqual(rows('SELECT agent_role,status,validated FROM calls WHERE job='+result.id+' ORDER BY attempt'),
    [...draft.roles, 'lead'].map(role => [role, 'success', 1]))
  assert.deepEqual(rows("SELECT job,delta FROM ledger WHERE kind='generate'"), [[result.id, -model.price]])
})
