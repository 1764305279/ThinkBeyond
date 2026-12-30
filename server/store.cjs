'use strict'

const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const {DatabaseSync} = require('node:sqlite')
const {randomBytes, createHash, scrypt, timingSafeEqual} = require('node:crypto')
const derive = require('node:util').promisify(scrypt)
const {check, integer, string, flag, username} = require('./common.cjs')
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
  const catalog = () => models().filter(m => m.enabled).map(m => ({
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
      run("UPDATE jobs SET status='failed',reason='interrupted',duration=?-created WHERE status='pending' AND created<?",
        now, now - 120000)
      run(`UPDATE calls SET status='failed',reason='interrupted',duration=?-started
        WHERE status='pending' AND job IN (SELECT id FROM jobs WHERE status='failed' AND reason='interrupted')`, now)
    })
  }
  maintenance()
  return {db, run, one, all, transaction, channelState, channelList, setChannel, audit, post, account, config, insertUser, model, models, catalog,
    needsAdmin, signIn, signOut, current, authenticate, saveModel, importModels, changeUser, adjust, updateSettings, maintenance}
}

module.exports = {openStore, ttl, digest, requestId, today, day}
