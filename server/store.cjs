'use strict'

const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const {DatabaseSync} = require('node:sqlite')
const {randomBytes, createHash, scrypt, timingSafeEqual} = require('node:crypto')
const derive = require('node:util').promisify(scrypt)
const {check, integer, string, flag, username} = require('./common.cjs')
const {seedAgents} = require('./agent-catalog.cjs')
const {modelId} = require('./providers.cjs')

const digest = value => createHash('sha256').update(value).digest('hex')
const nonce = () => randomBytes(32).toString('hex')
const ttl = 12 * 3600
const day = 86400000
const today = (now=Date.now()) => Math.floor((now + 8 * 3600000) / day) * day - 8 * 3600000
const requestId = id => {
  check(typeof id === 'string' && /^[a-zA-Z0-9_-]{16,80}$/.test(id), '缺少有效的请求编号。')
  return id
}
async function verifier(value, salt = nonce()) {
  check(typeof value === 'string' && value.trim().length >= 10 && value.length <= 128,
    '密码需为 10 至 128 个字符。')
  const hash = await derive(value, salt, 64, {N: 131072, r: 8, p: 1, maxmem: 160 * 1024 * 1024})
  return salt + '.' + hash.toString('hex')
}

function openStore(file, channels, demo) {
  const db = new DatabaseSync(file)
  require('./migrations.cjs').initialize(db, readFileSync(join(__dirname, 'schema.sql'), 'utf8'), transaction)
  const one = (q, ...args) => db.prepare(q).get(...args)
  const all = (q, ...args) => db.prepare(q).all(...args)
  const run = (q, ...args) => db.prepare(q).run(...args)
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      db.exec('COMMIT')
      return result
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }
  const config = () => one('SELECT * FROM settings')
  const needsAdmin = () => !one("SELECT 1 FROM accounts WHERE role='admin'")
  const account = id => one(`SELECT id,name,role,enabled,balance,
    (SELECT coalesce(sum(price),0) FROM jobs WHERE owner=accounts.id AND status='pending') held
    FROM accounts WHERE id=?`, id)
  const audit = (actor, action, detail) => run(
    'INSERT INTO audit(actor,action,detail,created) VALUES(?,?,?,?)', actor, action, detail, Date.now())
  const model = id => one('SELECT * FROM models WHERE id=?', id)
  const models = () => all('SELECT * FROM models ORDER BY price,id')
  function channelState(id) {
    const route = channels[id]
    const row = one('SELECT enabled,revision FROM channel_state WHERE id=?',id)
    const enabled = row ? !!row.enabled : !!route && !route.optIn
    return {enabled,revision:row?.revision || 0,configured:!!route?.ready,ready:enabled && !!route?.ready}
  }
  function setChannel(body, actor) {
    const {id} = body
    check(typeof id === 'string' && Object.hasOwn(channels,id), '请选择有效渠道。')
    const current = channelState(id)
    check(current.revision === body.revision, '渠道状态已改变，请刷新。',409)
    const enabled = flag(body.enabled)
    check(!enabled || current.configured, '请先在服务端配置渠道。')
    run(`INSERT INTO channel_state(id,enabled,revision) VALUES(?,?,1)
      ON CONFLICT(id) DO UPDATE SET enabled=excluded.enabled,revision=revision+1`,id,enabled)
    audit(actor, enabled ? '启用渠道' : '停用渠道', id+' · '+channels[id].name)
  }
  function channelList() {
    return Object.entries(channels).map(([id,route]) => ({
      id,name:route.name,hint:route.hint,protocol:route.protocol || id,...channelState(id),
      last:one(`SELECT j.status,j.reason,j.created,c.connected,c.structured,c.validated,
        CASE WHEN c.id IS NULL THEN NULL ELSE (c.input IS NOT NULL AND c.output IS NOT NULL AND coalesce(c.usage_invalid,0)=0) END metered
        FROM jobs j LEFT JOIN calls c ON c.job=j.id AND c.attempt=1
        WHERE j.channel=? ORDER BY j.id DESC LIMIT 1`,id)
    }))
  }
  const catalog = () => models().filter(m => m.enabled && channelState(m.channel).ready && modelId(m.upstream)).map(m => ({
    id: m.id, name: m.name, price: m.price, description: m.description, revision: m.revision,
    provider: channels[m.channel]?.name, ready: channelState(m.channel).ready
  }))

  function saveModel(fields, actor) {
    const {channel} = fields
    check(typeof channel === 'string' && Object.hasOwn(channels, channel), '请选择有效渠道。')
    const name = string(fields.name, 32)
    const upstream = string(fields.upstream, 100)
    check(modelId(upstream), '上游模型 ID 格式有误。')
    const price = integer(fields.price, 0, 100000)
    const description = string(fields.description, 100, 0)
    const enabled = flag(fields.enabled)
    const id = fields.id == null ? 0 : integer(fields.id, 1)
    const old = model(id)
    check(!id || old && old.revision === fields.revision, '该模型已更新，请刷新后再编辑。', 409)
    check(!one('SELECT id FROM models WHERE (name=? OR (channel=? AND upstream=?)) AND id<>?',
      name, channel, upstream, id), '显示名称或同渠道的模型 ID 已存在。', 409)
    const params = [name, channel, upstream, description, price, enabled]
    if (id) run(`UPDATE models SET name=?,channel=?,upstream=?,description=?,price=?,enabled=?,
      revision=revision+1 WHERE id=?`, ...params, id)
    else run('INSERT INTO models(name,channel,upstream,description,price,enabled) VALUES(?,?,?,?,?,?)', ...params)
    const summary = m => m.name + ' · ' + m.channel + '/' + m.upstream + ' · ' + m.price + ' 积分 · ' + (m.enabled ? '上架' : '下架')
    if (actor) audit(actor, id ? '编辑模型' : '新增模型', (old ? summary(old) + ' → ' : '') +
      summary({name, channel, upstream, price, enabled}))
  }

  function importModels({channel,items}, actor) {
    check(typeof channel === 'string' && Object.hasOwn(channels, channel), '请选择有效渠道。')
    check(Array.isArray(items) && items.length && items.length <= 50, '每次请选择 1 至 50 个模型。')
    const existing = models()
    const names = new Set(existing.map(m=>m.name.toLowerCase()))
    const byId = new Map(existing.filter(m=>m.channel===channel).map(m=>[m.upstream,m.name]))
    const rows = []
    for (const item of items) {
      const upstream = item?.upstream
      check(modelId(upstream), '上游模型 ID 格式有误。')
      if (byId.has(upstream)) {
        rows.push({upstream,name:byId.get(upstream),skip:true})
        continue
      }
      const base = item.name ? string(item.name,32) : upstream.slice(0,32)
      let name = base
      for (let n=1; names.has(name.toLowerCase()); n++) {
        const suffix = ' · '+channel+(n>1?'-'+n:'')
        name = base.slice(0,32-suffix.length).replace(/[\ud800-\udbff]$/,'') + suffix
      }
      names.add(name.toLowerCase())
      byId.set(upstream,name)
      rows.push({upstream,name,skip:false})
      if (actor) saveModel({channel,upstream,name,price:1,enabled:false,description:''},actor)
    }
    return {rows}
  }

  transaction(() => {
    if (!one('SELECT id FROM models LIMIT 1')) {
      const defaults = demo ? [
        ['轻量版 · 模拟', 'sandbox', 'demo-light', '本地规则模拟，体验快速创作', 2],
        ['进阶版 · 模拟', 'sandbox', 'demo-plus', '本地规则模拟，体验高价模型结算', 8]
      ] : [
        ['DeepSeek Flash', 'deepseek', 'deepseek-flash', '快速生成和单项修改', 2],
        ['GPT-4.1 mini', 'openai', 'gpt-4.1-mini', '日常创作和多参数调整', 4],
        ['DeepSeek Pro', 'deepseek', 'deepseek-v4-pro', '复杂描述和精细调整', 8]
      ]
      for (const [name, channel, upstream, description, price] of defaults)
        saveModel({name, channel, upstream, description, price, enabled: true})
    }
    seedAgents(run)
    if (demo && !one('SELECT id FROM agent_teams LIMIT 1')) {
      for (const [name,description,upstream,roles] of [
        ['玩法策划组','设计目标与挑战节奏','demo-light',['game-designer']],
        ['体验优化组','复核规则与新手体验','demo-plus',['rules','experience']]
      ]) run(`INSERT INTO agent_teams(name,description,model,roles,enabled,revision)
        SELECT ?,?,id,?,1,1 FROM models WHERE channel='sandbox' AND upstream=?`,
        name,description,JSON.stringify(roles),upstream)
    }
  })

  // Only called inside a write transaction. Pending jobs reserve available points
  // without changing the posted balance or creating a debit before validation.
  function post(owner, delta, kind, note, actor, {job = null, request = null, time = Date.now()} = {}) {
    const user = account(owner)
    check(user, '找不到此账号。', 404)
    check(user.balance + delta >= user.held, '可用积分不足，已预留的积分不可调减。', 409, 'balance')
    check(user.balance + delta <= 1000000000, '余额超出上限。')
    run('UPDATE accounts SET balance=balance+? WHERE id=?', delta, owner)
    run(`INSERT INTO ledger(owner,kind,delta,balance,note,actor,job,request,created)
      VALUES(?,?,?,?,?,?,?,?,?)`, owner, kind, delta, user.balance + delta, note, actor, job, request, time)
  }
  function adjust(actor, body) {
    const owner = integer(body.owner, 1)
    const delta = integer(body.delta, -1000000, 1000000)
    check(delta !== 0, '调整金额不能为零。')
    const note = string(body.note, 80, 2)
    const request = requestId(body.request)
    const prior = one('SELECT * FROM ledger WHERE request=?', request)
    if (prior) {
      check(prior.owner === owner && prior.actor === actor && prior.delta === delta && prior.note === note,
        '该操作编号已使用。', 409)
      return
    }
    post(owner, delta, 'adjust', note, actor, {request})
    audit(actor, '调整积分', account(owner).name + ' · ' + (delta > 0 ? '+' : '') + delta + ' · ' + note)
  }
  function changeUser(actor, body) {
    const owner = integer(body.owner, 1)
    const user = account(owner)
    check(user?.role === 'user', '只能更改创作者状态。')
    const enabled = flag(body.enabled)
    run('UPDATE accounts SET enabled=? WHERE id=?', enabled, owner)
    if (!enabled) run('DELETE FROM sessions WHERE owner=?', owner)
    audit(actor, enabled ? '启用账号' : '停用账号', user.name)
  }
  function updateSettings(actor, body) {
    const values = [flag(body.registration), integer(body.gift, 0, 10000), integer(body.daily, 1, 10000), flag(body.online)]
    const result = run('UPDATE settings SET registration=?,gift=?,daily=?,online=?,revision=revision+1 WHERE revision=?',
      ...values, integer(body.revision, 1))
    check(result.changes, '设置已变更，请刷新。', 409)
    audit(actor, '修改运营设置', '注册' + (values[0] ? '开放' : '关闭') + ' · 赠送 ' + values[1] +
      ' · 每日 ' + values[2] + ' 次 · 生成' + (values[3] ? '开放' : '暂停'))
  }

  const agentRole = id => one('SELECT * FROM agent_roles WHERE id=?', id)
  const agentSettings = () => one('SELECT * FROM agent_settings WHERE id=1')
  const skillColumns = 'id,role_id,name,kind,repo,source_path,source_url,license,pinned_commit,description'
  function agentConfig() {
    const settings = agentSettings()
    const roles = all(`SELECT id,name,kind,description,system,enabled,revision,soul,default_prompt
      FROM agent_roles ORDER BY system DESC,kind,id`)
    // The lead has a single editable profile in settings.
    const lead = roles.find(r => r.id === settings.main_role)
    lead.soul = settings.soul
    lead.default_prompt = settings.default_prompt
    const leadSkills = all('SELECT id,name,instructions,enabled,revision FROM agent_lead_skills ORDER BY position')
    return {settings, roles, leadSkills, ...teams.adminTeams(catalog()), skills: all(`SELECT ${skillColumns},enabled,revision FROM agent_skills ORDER BY role_id,id`)}
  }
  function publicAgent() {
    return one(`SELECT r.name,r.description FROM agent_settings s
      JOIN agent_roles r ON r.id=s.main_role WHERE s.id=1`)
  }
  function agentContext(id) {
    const role = agentRole(string(id, 48))
    check(role, '找不到此 Agent 职位。', 404)
    check(role.enabled, '该职位已停用。', 409)
    const {name, description} = role
    if (role.system) {
      const s = agentSettings()
      return {id:role.id, name, description, soul:s.soul, defaultPrompt:s.default_prompt,
        questionPolicy:s.question_policy, maxParallel:s.max_parallel, maxAttempts:s.max_attempts,
        skills:all('SELECT id,name,instructions FROM agent_lead_skills WHERE enabled=1 ORDER BY position'),
        roles:all('SELECT id,name,kind,description FROM agent_roles WHERE system=0 AND enabled=1 ORDER BY id')}
    }
    // Only pinned reference metadata, never external instructions or account data.
    return {id:role.id, name, description, soul:role.soul, defaultPrompt:role.default_prompt,
      skills:all(`SELECT ${skillColumns} FROM agent_skills WHERE role_id=? AND enabled=1 ORDER BY id`, role.id)}
  }
  function saveAgentSettings(actor, body) {
    const role = agentRole(string(body.mainRole, 48))
    check(role?.system && role.kind === 'lead' && role.enabled, '主 Agent 必须是启用中的负责人角色。')
    const values = [role.id, string(body.soul, 12000, 20), string(body.defaultPrompt, 18000, 20),
      string(body.questionPolicy, 8000, 20), integer(body.maxParallel, 1, 8), integer(body.maxAttempts, 1, 3)]
    const result = run(`UPDATE agent_settings SET main_role=?,soul=?,default_prompt=?,question_policy=?,
      max_parallel=?,max_attempts=?,revision=revision+1,updated=? WHERE id=1 AND revision=?`,
      ...values, Date.now(), integer(body.revision, 1))
    check(result.changes, '主 Agent 配置已变更，请刷新后再编辑。', 409)
    audit(actor, '修改主Agent配置', role.name + ' · 并行 ' + values[4] + ' · 最多尝试 ' + values[5])
  }
  function saveLeadSkill(actor, body) {
    const id = string(body.id, 48)
    const skill = one('SELECT name FROM agent_lead_skills WHERE id=?', id)
    check(skill, '找不到此负责人技能。', 404)
    const enabled = flag(body.enabled)
    const result = run(`UPDATE agent_lead_skills SET instructions=?,enabled=?,revision=revision+1,updated=?
      WHERE id=? AND revision=?`, string(body.instructions, 4000, 20), enabled, Date.now(), id, integer(body.revision, 1))
    check(result.changes, '负责人技能已更新，请刷新后再编辑。', 409)
    audit(actor, '修改负责人技能', skill.name + (enabled ? ' · 启用' : ' · 停用'))
  }
  function saveAgentRole(actor, body) {
    const id = string(body.id, 48).toLowerCase()
    check(/^[a-z][a-z0-9-]{1,47}$/.test(id), '职位编号只能使用小写字母、数字和短横线。')
    const kind = string(body.kind, 12)
    check(id !== 'lead' && ['specialist','reviewer'].includes(kind), '主要负责人只能在负责人配置中编辑。')
    const name = string(body.name, 60), description = string(body.description, 240)
    const soul = string(body.soul, 8000, 20), prompt = string(body.defaultPrompt, 12000, 20)
    const enabled = flag(body.enabled), old = agentRole(id), now = Date.now()
    if (old) {
      check(body.revision != null, '该职位编号已存在。', 409)
      const result = run(`UPDATE agent_roles SET name=?,kind=?,description=?,soul=?,default_prompt=?,enabled=?,
        revision=revision+1,updated=? WHERE id=? AND system=0 AND revision=?`,
        name, kind, description, soul, prompt, enabled, now, id, integer(body.revision, 1))
      check(result.changes, '该职位已更新，请刷新后再编辑。', 409)
    } else {
      check(body.revision == null, '找不到此 Agent 职位。', 404)
      run(`INSERT INTO agent_roles(id,name,kind,description,soul,default_prompt,system,enabled,revision,created,updated)
        VALUES(?,?,?,?,?,?,0,?,1,?,?)`, id, name, kind, description, soul, prompt, enabled, now, now)
    }
    audit(actor, old ? '编辑Agent职位' : '新增Agent职位', name)
  }
  function changeAgentRoleStatus(actor, body) {
    const id = string(body.id, 48), role = agentRole(id)
    check(role, '找不到此 Agent 职位。', 404)
    const enabled = flag(body.enabled)
    check(!role.system || enabled, '主要负责人不能停用。')
    const result = run('UPDATE agent_roles SET enabled=?,revision=revision+1,updated=? WHERE id=? AND revision=?',
      enabled, Date.now(), id, integer(body.revision, 1))
    check(result.changes, '该职位已变更，请刷新后再编辑。', 409)
    audit(actor, enabled ? '启用Agent职位' : '停用Agent职位', role.name)
  }
  function changeAgentSkillStatus(actor, body) {
    const id = string(body.id, 80), skill = one('SELECT * FROM agent_skills WHERE id=?', id)
    check(skill, '找不到此 Agent 技能。', 404)
    const enabled = flag(body.enabled)
    const result = run('UPDATE agent_skills SET enabled=?,revision=revision+1,updated=? WHERE id=? AND revision=?',
      enabled, Date.now(), id, integer(body.revision, 1))
    check(result.changes, '该技能已变更，请刷新后再编辑。', 409)
    audit(actor, enabled ? '启用Agent技能' : '停用Agent技能', skill.name)
  }

  function insertUser(name, hash, role, gift, actor) {
    check(!one('SELECT id FROM accounts WHERE name=?', name), '账号已存在，请更换名称。', 409)
    const id = run('INSERT INTO accounts(name,verifier,role,created) VALUES(?,?,?,?)',
      name, hash, role, Date.now()).lastInsertRowid
    if (gift) post(id, gift, 'gift', '开户赠送', actor || id)
    audit(actor || id, role === 'admin' ? '初始化管理员' : actor ? '创建账号' : '注册账号', name)
    return id
  }
  async function authenticate(action, body, actor) {
    const name = username(body.name)
    const row = action === 'login' && one('SELECT * FROM accounts WHERE name=?', name)
    const hash = await verifier(body.password, row?.verifier?.split('.')[0])
    return transaction(() => {
      if (action === 'login') {
        check(row && row.verifier.length === hash.length && timingSafeEqual(Buffer.from(row.verifier), Buffer.from(hash)),
          '账号或密码不正确。', 401)
        check(account(row.id).enabled, '该账号已停用。', 403)
        return row.id
      }
      const setup = action === 'setup'
      if (setup) check(needsAdmin(), '管理员已初始化。', 409)
      else if (actor) check(account(actor)?.role === 'admin', '无管理权限。', 403)
      else check(config().registration && !needsAdmin(), '暂未开放注册。', 403)
      return insertUser(name, hash, setup ? 'admin' : 'user', setup ? 0 :
        actor ? integer(body.gift, 0, 10000) : config().gift, actor)
    })
  }
  function signIn(owner) {
    const raw = nonce()
    run('INSERT INTO sessions(digest,owner,expires) VALUES(?,?,?)', digest(raw), owner, Date.now() + ttl * 1000)
    return raw
  }
  function current(raw) {
    if (!raw) return null
    const row = one('SELECT owner FROM sessions WHERE digest=? AND expires>?', digest(raw), Date.now())
    const user = row && account(row.owner)
    return user?.enabled ? user : null
  }
  function signOut(raw) {
    if (raw) run('DELETE FROM sessions WHERE digest=?', digest(raw))
  }
  function maintenance() {
    run('DELETE FROM sessions WHERE expires<=?', Date.now())
    transaction(() => {
      const now = Date.now()
      run('DELETE FROM risk_decisions WHERE created<?', now - 30 * day)
      run("UPDATE jobs SET status='failed',reason='interrupted',duration=?-created WHERE status='pending' AND created<?-CASE WHEN team IS NULL THEN 0 ELSE 120000 END",
        now, now - 120000)
      run(`UPDATE calls SET status='failed',reason='interrupted',duration=?-started
        WHERE status='pending' AND job IN (SELECT id FROM jobs WHERE status='failed' AND reason='interrupted')`, now)
    })
  }
  maintenance()
  const compute = require('./compute.cjs')({one,all,run,audit})
  function resolveRoute(row) {
    if (row?.channel?.startsWith('compute:')) return compute.route(Number(row.channel.slice(8)))
    const route = row && channels[row.channel]
    return route && {...route, ready: channelState(row.channel).ready}
  }
  const teams = require('./teams.cjs')({one,all,run,model,models,agentSettings,agentContext,agentRole,channelState,audit,digest,
    computeGroup:compute.group, computeGroups:compute.groups})
  return {...teams, ...compute, resolveRoute, db, run, one, all, transaction, channelState, channelList, setChannel, audit, post, account, config, insertUser, model, models, catalog,
    needsAdmin, signIn, signOut, current, authenticate, saveModel, importModels, changeUser, adjust, updateSettings,
    agentConfig, publicAgent, agentContext, saveAgentSettings, saveAgentRole, changeAgentRoleStatus,
    changeAgentSkillStatus, saveLeadSkill, maintenance}
}

module.exports = {openStore, ttl, digest, requestId, today, day}
