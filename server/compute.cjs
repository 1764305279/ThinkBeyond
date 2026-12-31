'use strict'

const {check, integer, string, flag} = require('./common.cjs')
const {modelId} = require('./providers.cjs')

const protocols = new Set(['compatible', 'openai', 'deepseek'])
const events = new Set(['success', 'response'])

function safeUrl(value) {
  let url
  try { url = new URL(value) } catch {}
  check(/^https:\/\/[^/]+\//i.test(value) && !/[?#\s\\]/.test(value) &&
    url?.protocol === 'https:' && !url.username && !url.password &&
    url.pathname !== '/', '自定义接口必须是完整的 HTTPS 地址。')
  return url.href
}

// The service deliberately keeps the secret out of every object returned to UI/API callers.
module.exports = function computeService({one, all, run, audit}) {
  const accountRow = id => one('SELECT * FROM compute_accounts WHERE id=?', id)
  const pricingRow = id => one('SELECT * FROM compute_pricing WHERE id=?', id)

  function publicAccount(row) {
    return {
      id: row.id, name: row.name, protocol: row.protocol, url: row.url,
      enabled: !!row.enabled, configured: !!row.api_key, revision: row.revision,
      created: row.created, updated: row.updated
    }
  }
  function publicPricing(row) {
    return {...row, enabled: !!row.enabled}
  }
  function publicGroup(row) {
    const account = accountRow(row.account_id)
    const pricing = pricingRow(row.pricing_id)
    const ready = !!(row.enabled && account?.enabled && account?.api_key && pricing?.enabled &&
      modelId(row.upstream))
    return {
      id: row.id, name: row.name, description: row.description,
      account_id: row.account_id, account: account?.name || '账号已删除', accountRevision: account?.revision,
      upstream: row.upstream, pricing_id: row.pricing_id,
      pricing: pricing ? publicPricing(pricing) : null,
      price: pricing?.price ?? 0, enabled: !!row.enabled, ready,
      revision: row.revision, created: row.created, updated: row.updated
    }
  }
  function accounts() { return all('SELECT * FROM compute_accounts ORDER BY id').map(publicAccount) }
  function pricing() { return all('SELECT * FROM compute_pricing ORDER BY id').map(publicPricing) }
  function groups() { return all('SELECT * FROM compute_groups ORDER BY id').map(publicGroup) }

  function saveAccount(actor, body) {
    const id = body.id == null ? 0 : integer(body.id, 1)
    const old = id ? accountRow(id) : null
    const name = string(body.name, 48)
    const protocol = string(body.protocol, 16)
    check(protocols.has(protocol), '不支持此接口协议。')
    const url = safeUrl(string(body.url, 500))
    const supplied = string(body.apiKey ?? '', 500, 0)
    check(!supplied || /^[!-~]+$/.test(supplied), 'API Key 格式无效。')
    check(!old || old.url === url || supplied, '更换接口地址时请重新填写 API Key。')
    const key = supplied || old?.api_key
    check(key, '请填写 API Key。')
    const enabled = flag(body.enabled)
    check(!one('SELECT id FROM compute_accounts WHERE name=? AND id<>?', name, id), '算力账号名称已使用。', 409)
    const now = Date.now()
    if (id) {
      check(old && old.revision === integer(body.revision, 1), '算力账号已变更，请刷新。', 409)
      const result = run(`UPDATE compute_accounts SET name=?,protocol=?,url=?,api_key=?,enabled=?,
        revision=revision+1,updated=? WHERE id=? AND revision=?`,
        name, protocol, url, key, enabled, now, id, old.revision)
      check(result.changes, '算力账号已变更，请刷新。', 409)
    } else {
      check(body.revision == null, '找不到算力账号。', 404)
      run(`INSERT INTO compute_accounts(name,protocol,url,api_key,enabled,revision,created,updated)
        VALUES(?,?,?,?,?,1,?,?)`, name, protocol, url, key, enabled, now, now)
    }
    audit(actor, id ? '编辑算力账号' : '新增算力账号', name + ' · ' + protocol + ' · ' + (enabled ? '启用' : '停用'))
  }

  function savePricing(actor, body) {
    const id = body.id == null ? 0 : integer(body.id, 1)
    const old = id ? pricingRow(id) : null
    const name = string(body.name, 48)
    const unit = string(body.unit, 12)
    const billingEvent = string(body.billingEvent, 12)
    check(unit === 'call' || unit === 'token', '请选择计费单位。')
    check(events.has(billingEvent), '请选择计费时点。')
    const price = integer(body.price ?? 0, 0, 100000000)
    const inputRate = integer(body.inputRate ?? 0, 0, 100000000)
    const outputRate = integer(body.outputRate ?? 0, 0, 100000000)
    const enabled = flag(body.enabled)
    check(unit !== 'token' || (price > 0 && (inputRate > 0 || outputRate > 0)),
      '按 Token 计费请填写费率和单阶段积分上限。')
    check(!one('SELECT id FROM compute_pricing WHERE name=? AND id<>?', name, id), '计费规则名称已使用。', 409)
    const now = Date.now()
    if (id) {
      check(old && old.revision === integer(body.revision, 1), '计费规则已变更，请刷新。', 409)
      const result = run(`UPDATE compute_pricing SET name=?,unit=?,billing_event=?,price=?,input_rate=?,output_rate=?,
        enabled=?,revision=revision+1,updated=? WHERE id=? AND revision=?`,
        name, unit, billingEvent, price, inputRate, outputRate, enabled, now, id, old.revision)
      check(result.changes, '计费规则已变更，请刷新。', 409)
    } else {
      check(body.revision == null, '找不到计费规则。', 404)
      run(`INSERT INTO compute_pricing(name,unit,billing_event,price,input_rate,output_rate,enabled,revision,created,updated)
        VALUES(?,?,?,?,?,?,?,1,?,?)`, name, unit, billingEvent, price, inputRate, outputRate, enabled, now, now)
    }
    audit(actor, id ? '编辑算力计费规则' : '新增算力计费规则', name + ' · ' + unit + ' · ' + price + ' 积分')
  }

  function saveGroup(actor, body) {
    const id = body.id == null ? 0 : integer(body.id, 1)
    const old = id ? one('SELECT * FROM compute_groups WHERE id=?', id) : null
    const name = string(body.name, 48)
    const description = string(body.description ?? '', 160, 0)
    const accountId = integer(body.accountId, 1)
    const upstream = string(body.upstream, 100)
    const pricingId = integer(body.pricingId, 1)
    const account = accountRow(accountId), rule = pricingRow(pricingId)
    check(account, '请选择有效的算力账号。', 404)
    check(rule, '请选择有效的计费规则。', 404)
    check(modelId(upstream), '上游模型 ID 格式有误。')
    const enabled = flag(body.enabled)
    check(!enabled || (account.enabled && rule.enabled), '启用分组前请先启用账号和计费规则。')
    check(!one('SELECT id FROM compute_groups WHERE name=? AND id<>?', name, id), '算力分组名称已使用。', 409)
    const now = Date.now()
    if (id) {
      check(old && old.revision === integer(body.revision, 1), '算力分组已变更，请刷新。', 409)
      const result = run(`UPDATE compute_groups SET name=?,description=?,account_id=?,upstream=?,pricing_id=?,enabled=?,
        revision=revision+1,updated=? WHERE id=? AND revision=?`,
        name, description, accountId, upstream, pricingId, enabled, now, id, old.revision)
      check(result.changes, '算力分组已变更，请刷新。', 409)
    } else {
      check(body.revision == null, '找不到算力分组。', 404)
      run(`INSERT INTO compute_groups(name,description,account_id,upstream,pricing_id,enabled,revision,created,updated)
        VALUES(?,?,?,?,?,?,1,?,?)`, name, description, accountId, upstream, pricingId, enabled, now, now)
    }
    audit(actor, id ? '编辑算力分组' : '新增算力分组', name + ' · ' + upstream + ' · ' + rule.name)
  }

  function group(id) {
    const row = one('SELECT * FROM compute_groups WHERE id=?', integer(id, 1))
    return row && publicGroup(row)
  }
  function route(id) {
    const row = one(`SELECT g.*,a.protocol,a.url,a.api_key,a.enabled account_enabled,p.enabled pricing_enabled,p.price
      FROM compute_groups g JOIN compute_accounts a ON a.id=g.account_id
      JOIN compute_pricing p ON p.id=g.pricing_id WHERE g.id=?`, integer(id, 1))
    if (!row) return null
    const ready = !!(row.enabled && row.account_enabled && row.api_key && row.pricing_enabled && modelId(row.upstream))
    return {name:row.name, url:row.url, key:row.api_key, protocol:row.protocol, ready,
      computeGroup:row.id, upstream:row.upstream, price:row.price}
  }
  function computeConfig() { return {accounts:accounts(), groups:groups(), pricing:pricing()} }
  return {accounts, groups, pricing, computeConfig, saveAccount, savePricing, saveGroup, group, route}
}

// Stage metering is distinct from the single ledger entry for a successful job.
// Missing usage cannot turn a metered stage into either a free or a full-price call.
module.exports.stagePoints = function stagePoints(rule,usage,status) {
  if (!rule) return null
  if (status !== 'success' && !(rule.billing_event === 'response' && usage.complete)) return 0
  if (rule.unit === 'call') return rule.price
  if (usage.invalid || ![usage.input,usage.output].every(n=>Number.isSafeInteger(n) && n>=0 && n<10000000)) return null
  const millionths = usage.input * rule.input_rate + usage.output * rule.output_rate
  return Math.min(rule.price,Math.ceil(millionths/1000000))
}
