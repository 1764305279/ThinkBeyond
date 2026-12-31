'use strict'

const {Problem, check, integer, string} = require('./common.cjs')
const {digest, requestId, today} = require('./store.cjs')
const {currentPrice, estimate} = require('./pricing.cjs')

const cloudModes = ['collect','avoid','tap']
const changed = (cfg, base) => Object.keys(base).some(key =>
  (cfg.mode !== 'avoid' || !['item','target'].includes(key)) && cfg[key] !== base[key])
function validate(engine, cfg) {
  // Rust tolerates an unused target in survival mode. Require a sane value
  // here as well, since the rule can be restored in a later edit.
  return cfg && cloudModes.includes(cfg.mode) &&
    Number.isInteger(cfg.target) && cfg.target >= 1 && cfg.target <= 50 &&
    !engine.validate(cfg)
}

function jobService(store, channels, engine, generate) {
  const {one, run, transaction, config, account, model, post, audit} = store

  function receipt(owner, id) {
    const job = one('SELECT id,name,status,price,reason,result FROM jobs WHERE id=? AND owner=?', id, owner)
    check(job, '未找到生成记录。', 404)
    const {result, ...fields} = job
    return {...fields, cfg: result ? JSON.parse(result) : null, user: account(owner)}
  }

  function reserve(owner, body, probe, input) {
    const request = requestId(body.request)
    const fingerprint = digest(JSON.stringify([body.model, body.revision, input]))
    const prior = one('SELECT id,fingerprint FROM jobs WHERE owner=? AND request=?', owner, request)
    if (prior) {
      check(prior.fingerprint === fingerprint, '同一编号的提交内容不一致。', 409)
      return {id: prior.id, replay: true}
    }
    check(!engine.decodeWater(input.prompt), '挖土引水请使用本地规则。')
    const row = model(integer(body.model, 1))
    const settings = config()
    const user = account(owner)
    check(user?.enabled, '账号已停用。', 403)
    check(!probe || user.role === 'admin', '无管理权限。', 403)
    check(probe || settings.online, '云端生成已暂停，可切换本地规则。', 503, 'paused')
    check(row && (row.enabled || probe) && channels[row.channel]?.ready && (probe || store.channelState(row.channel).ready), '此模型暂不可用，请重新选择。', 409, 'unavailable')
    check(row.revision === body.revision, '模型或价格已变动，请核对最新单价后再提交。', 409, 'stale')
    const price = probe ? 0 : row.price
    check(user.balance - user.held >= price, '可用积分不足，请联系管理员或切换本地规则。', 409, 'balance')
    const now = Date.now()
    const count = (where, ...args) => one('SELECT count(*) n FROM jobs WHERE ' + where, ...args).n
    check(!count("owner=? AND status='pending'", owner), '上一次生成尚未完成。', 409, 'busy')
    check(count("status='pending'") < 12, '生成任务繁忙，请稍后重试。', 429, 'busy')
    check(count('owner=? AND created>=?', owner, now - 60000) < 10, '请求频繁，请稍候再试。', 429, 'limited')
    check(probe || count("owner=? AND kind<>'probe' AND created>=?", owner, today()) < settings.daily,
      '已达今日调用上限，明天可继续使用。', 429, 'daily')
    const id = run(`INSERT INTO jobs(owner,request,fingerprint,kind,model,name,channel,upstream,price,status,created,quote_revision)
      VALUES(?,?,?,?,?,?,?,?,?,'pending',?,?)`, owner, request, fingerprint, input.kind, row.id, row.name,
      row.channel, row.upstream, price, now, row.revision).lastInsertRowid
    const purchase = currentPrice(store,row)
    run("INSERT INTO calls(job,attempt,started,status,purchase,currency) VALUES(?,1,?,'pending',?,?)",
      id,now,purchase?.id ?? null,purchase?.terms.currency ?? null)
    if (probe) audit(owner, '测试渠道', row.name + ' · #' + id)
    return {id, row, price, now, purchase}
  }

  async function execute(owner, body, probe = false) {
    const input = probe ? {kind: 'probe', prompt: '森林中点击 8 只萤火虫', base: engine.defaults(), forced: ''} :
      {kind: body.kind, prompt: string(body.prompt, 240), base: body.base, forced: body.forced || ''}
    check(probe || ['create','edit','remix'].includes(input.kind), '生成类型有误。')
    check(!input.forced || cloudModes.includes(input.forced), '玩法有误。')
    check(validate(engine, input.base), '请先修正当前草稿。')
    const {id, replay, row, price, now, purchase} = transaction(() => reserve(owner, body, probe, input))
    if (replay) return receipt(owner, id)
    const usage = {input: null, output: null}
    function finishCall(status, reason = null) {
      run(`UPDATE calls SET status=?,reason=?,duration=?,input=?,output=?,connected=?,structured=?,validated=?,
        cache_read=?,cache_write=?,response_model=?,response_id=?,usage_invalid=?,cost_pico=?
        WHERE job=? AND attempt=1 AND status='pending'`,
        status, reason, Date.now() - now, usage.input, usage.output,
        usage.connected ?? null, usage.structured ?? null, usage.validated ?? null,
        usage.read ?? null,usage.write ?? null,usage.responseModel ?? null,usage.responseId ?? null,
        Number(!!usage.invalid),estimate(purchase?.terms,usage,status),id)
    }
    try {
      const cfg = await generate(row, input, usage)
      usage.validated = 0
      check(validate(engine, cfg) && (!input.forced || cfg.mode === input.forced),
        '生成结果不符合游戏规则，请修改描述再试。', 422, 'rules')
      check(!['edit','remix'].includes(input.kind) || changed(cfg, input.base),
        '没有产生有效改动，请换一种描述。', 422, 'unchanged')
      usage.validated = 1
      transaction(() => {
        check(account(owner).enabled, '该账号已停用。', 403, 'disabled')
        const written = run(`UPDATE jobs SET status='success',result=?,duration=?,input=?,output=?
          WHERE id=? AND status='pending'`, JSON.stringify(cfg), Date.now() - now, usage.input, usage.output, id)
        check(written.changes, '任务已经失效。', 409, 'interrupted')
        finishCall('success')
        if (!probe) post(owner, -price, 'generate', row.name, owner, {job: id})
      })
      return receipt(owner, id)
    } catch (err) {
      const issue = err instanceof Problem ? err : new Problem(500, '生成未完成。', 'internal')
      transaction(() => {
        run(`UPDATE jobs SET status='failed',reason=?,duration=?,input=?,output=?
          WHERE id=? AND status='pending'`, issue.code, Date.now() - now, usage.input, usage.output, id)
        finishCall('failed', issue.code)
      })
      throw new Problem(issue.status, issue.message + ' 未扣积分。', issue.code)
    }
  }
  // A read never reserves credits or replays generation. Missing and foreign IDs look alike.
  function progress(owner, request) {
    const job = one('SELECT status FROM jobs WHERE owner=? AND request=?', owner, requestId(request))
    return {status: job?.status ?? 'unknown'}
  }
  return {execute, receipt, progress}
}
module.exports = {jobService}
