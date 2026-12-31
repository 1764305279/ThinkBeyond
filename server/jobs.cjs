'use strict'

const {Problem, check, integer, string} = require('./common.cjs')
const {digest, requestId, today} = require('./store.cjs')
const {currentPrice} = require('./pricing.cjs')
const {reserveBudget,settle} = require('./budget.cjs')
const risk = require('./risk.cjs')
const {stagePoints} = require('./compute.cjs')

const cloudModes = ['collect','avoid','tap']
const changed = (cfg, base) => Object.keys(base).some(key =>
  (cfg.mode !== 'avoid' || !['item','target'].includes(key)) && cfg[key] !== base[key])
function validate(engine, cfg) {
  // Rust tolerates an unused target in survival mode. Require a sane value
  // here as well, since the rule can be restored in a later edit.
  return cfg && cloudModes.includes(cfg.mode) && Object.keys(cfg).length === ruleKeys.length && ruleKeys.every(key=>Object.hasOwn(cfg,key)) &&
    Number.isInteger(cfg.target) && cfg.target >= 1 && cfg.target <= 50 &&
    !engine.validate(cfg)
}

const kinds = ['create','edit','remix']
const requestKeys = ['kind','prompt','base','forced','owner','team','model','revision','request','guided']
const ruleKeys = ['theme','mode','time','target','lives','speed','item']

function classify(engine, input) {
  const {kind,prompt,base,forced} = input
  const fallback = {kind,status:'clarify',reason:'classification_unavailable',fields:[],cfg:null,
    message:'暂时无法判断用途，请重新描述游戏规则。'}
  let decision
  // Classify a guided supplement relative to the selected preset. The task
  // remains a creation for pricing, permissions, quotas and replay.
  const scope = input.guided ? 'edit' : kind
  try { decision = engine.classify(prompt,scope,base,input.guided?'':forced) }
  catch { return fallback }
  if (decision?.kind !== scope || !Array.isArray(decision.fields) ||
      !decision.fields.every(key => ruleKeys.includes(key))) return fallback
  if (input.guided) {
    if (decision.fields.some(key=>['mode','theme','item'].includes(key)))
      return {...fallback,reason:'preset_conflict',message:'补充想法与所选分类或风格冲突，请调整选项。'}
    decision = {...decision,kind}
  }
  switch (decision.status) {
    case 'cloud':
      return decision.reason === 'balance' && decision.fields.length && decision.cfg === null &&
        (!decision.fields.includes('mode') || ['tap','collect','avoid'].includes(decision.required_mode)) &&
        (kind === 'create' || base) ? decision : fallback
    case 'local':
    case 'confirm':
      return validate(engine, decision.cfg) ? decision : fallback
    case 'reject':
    case 'clarify':
    case 'unsupported':
      return decision.cfg === null ? decision : fallback
    default:
      return fallback
  }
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
    // Key order is not part of a GameSpec. Older receipts used the submitted order.
    check(body.team===undefined || (!probe && body.model===undefined && Number.isSafeInteger(body.team) &&
      body.team>0 && typeof body.revision==='string'),'请仅提交所选团队及其版本。')
    const hash = data => digest(JSON.stringify([body.team===undefined ? body.model : ['team',body.team], body.revision, data]))
    const canonical = input.base ? {...input,base:Object.fromEntries(ruleKeys.map(k=>[k,input.base[k]]))} : input
    const fingerprint = hash(canonical)
    const prior = one('SELECT id,fingerprint FROM jobs WHERE owner=? AND request=?', owner, request)
    if (prior) {
      check(prior.fingerprint === fingerprint || prior.fingerprint === hash(input), '同一编号的提交内容不一致。', 409)
      return {id: prior.id, replay: true}
    }
    // Resolve old request IDs first, including pre-policy paid jobs. Free
    // decisions end here, before quotas, price lookup, holds or call records.
    check(!engine.decodeWater?.(input.prompt), '挖土引水可从示例打开。')
    const user = account(owner)
    check(user?.enabled, '账号已停用。', 403)
    check(!probe || user.role === 'admin', '无管理权限。', 403)
    const now = Date.now()
    const policy = risk.current(store)
    const member = risk.member(store,owner)
    const rule = policy.groups[member.risk_group]
    const decision = probe ? null : classify(engine, input)
    if (decision && decision.status !== 'cloud') {
      return {decision:risk.observe(store,owner,request,decision,policy,member,now)}
    }
    const team = body.team===undefined ? null : store.resolveTeam(body.team,body.revision)
    const row = team?.model ?? model(integer(body.model, 1))
    const settings = config()
    check(probe || settings.online, '云端生成已暂停，请稍后重试。', 503, 'paused')
    const groups = team?.groups ?? []
    check(row && (row.enabled || probe) && (groups.length || store.channelState(row.channel).ready),
      '此模型暂不可用，请重新选择。', 409, 'unavailable')
    check(team || row.revision === body.revision, '模型或价格已变动，请核对最新单价后再提交。', 409, 'stale')
    if (!probe) risk.authorize(member,rule,input,row,now)
    const price = probe ? 0 : team?.public.price ?? row.price
    check(user.balance - user.held >= price, '可用积分不足，请联系管理员。', 409, 'balance')
    const count = (where, ...args) => one('SELECT count(*) n FROM jobs WHERE ' + where, ...args).n
    check(!count("owner=? AND status='pending'", owner), '上一次生成尚未完成。', 409, 'busy')
    check(count("status='pending'") < 12, '生成任务繁忙，请稍后重试。', 429, 'busy')
    check(count('owner=? AND created>?', owner, now - 60000) < 10, '请求频繁，请稍候再试。', 429, 'limited')
    check(probe || count("owner=? AND kind<>'probe' AND created>?", owner, now-60000) < rule.minute,
      '已达账号每分钟生成上限，请稍后再试。', 429, 'limited')
    check(probe || count("owner=? AND kind<>'probe' AND created>=?", owner, today(now)) < Math.min(settings.daily,rule.daily),
      '已达今日调用上限，明天可继续使用。', 429, 'daily')
    if (input.kind === 'create' && !input.guided) input.base = engine.defaults()
    const name = team?.public.name ?? row.name
    const id = run(`INSERT INTO jobs(owner,request,fingerprint,kind,model,name,channel,upstream,price,status,created,
      quote_revision,policy_revision,policy_group,team,team_revision) VALUES(?,?,?,?,?,?,?,?,?,'pending',?,?,?,?,?,?)`,
      owner, request, fingerprint, input.kind, row.id, name,groups.length?'compute:'+groups[0].id:row.channel,
      groups[0]?.upstream??row.upstream,price,now,row.revision,
      probe?null:policy.revision,probe?null:member.risk_group,team?.public.id??null,team?.public.revision??null).lastInsertRowid
    const stages = team?.stages ?? [null]
    const initial = team ? {...input,agent:stages[0],fields:decision.fields} : input
    const call = startCall(id,1,owner,row,initial,now,groups[0])
    if (probe) audit(owner, '测试渠道', row.name + ' · #' + id)
    return {id,row,price,now,name,call,stages,groups,fields:decision?.fields,requiredMode:decision?.required_mode}
  }

  function startCall(id,attempt,owner,row,input,started,group) {
    const providerModel = group ? {...row,channel:'compute:'+group.id,upstream:group.upstream,
      name:group.name,price:group.price,computeGroup:group.id} : row
    const route = group ? store.resolveRoute(providerModel) : channels[row.channel]
    check(route?.ready, '算力分组尚未就绪，请重新选择。', 409, 'unavailable')
    const purchase = group ? null : currentPrice(store,providerModel)
    const {cap,revision} = reserveBudget(store,owner,providerModel,input,route,purchase,started)
    run(`INSERT INTO calls(job,attempt,started,status,purchase,currency,reserved_pico,budget_revision,agent_role,
      compute_group,compute_upstream,compute_rule) VALUES(?,?,?,'pending',?,?,?,?,?,?,?,?)`,
      id,attempt,started,purchase?.id??null,purchase?.terms.currency??null,cap,revision,input.agent?.id??null,
      group?.id??null,group?.upstream??null,group ? JSON.stringify(group.pricing) : null)
    return {purchase,cap,input,started,model:providerModel,pricing:group?.pricing}
  }

  async function execute(owner, body, probe = false) {
    const input = probe ? {kind: 'probe', prompt: '森林中点击 8 只萤火虫', base: engine.defaults(), forced: ''} :
      {kind: body.kind, prompt: string(body.prompt, 240), base: body.base, forced: body.forced ?? ''}
    check(probe || kinds.includes(input.kind), '生成类型有误。')
    check(probe || Object.keys(body).every(key=>requestKeys.includes(key)), '含有未开放的请求参数。')
    check(input.forced === '' || cloudModes.includes(input.forced), '玩法有误。')
    check(input.base == null || validate(engine, input.base),
      '请先修正当前草稿。')
    // Keep the original fingerprint for requests made before guided creation.
    if (body.guided !== undefined) {
      check(body.guided === true && input.kind === 'create' && input.forced === input.base?.mode,
        '请在 AI 创作中选择与模板一致的玩法。')
      input.guided = true
    }
    const job = transaction(() => reserve(owner, body, probe, input))
    const {id, replay, row, price, now, decision, fields, requiredMode, stages, groups, name} = job
    if (replay) return receipt(owner, id)
    if (decision) return decision
    let call = job.call, attempt = 1, usage
    let charge = groups.length ? 0 : price
    function finishCall(status, reason = null) {
      if (!call) return
      const {purchase,cap,started} = call
      const {cost,posted,anomaly}=settle(purchase?.terms,usage,status,cap)
      run(`UPDATE calls SET status=?,reason=?,duration=?,input=?,output=?,connected=?,structured=?,validated=?,
        cache_read=?,cache_write=?,response_model=?,response_id=?,usage_invalid=?,cost_pico=?,posted_pico=?,anomaly=?,compute_points=?
        WHERE job=? AND attempt=? AND status='pending'`,
        status, reason, Date.now() - started, usage.input, usage.output,
        usage.connected ?? null, usage.structured ?? null, usage.validated ?? null,
        usage.read ?? null,usage.write ?? null,usage.responseModel ?? null,usage.responseId ?? null,
        Number(!!usage.invalid),cost,posted,anomaly,stagePoints(call.pricing,usage,status),id,attempt)
    }
    function checkTeam() {
      if (body.team===undefined) return
      check(config().online,'云端生成已暂停。',503,'paused')
      check(account(owner).enabled,'该账号已停用。',403,'disabled')
      const team = store.resolveTeam(body.team,body.revision)
      const member = risk.member(store,owner)
      risk.authorize(member,risk.current(store).groups[member.risk_group],input,team.model,Date.now())
    }
    try {
      let cfg
      for (;;) {
        usage = {input:null,output:null}
        cfg = await generate(call.model, call.input, usage)
        usage.validated = 0
        check(validate(engine, cfg) && (!input.forced || cfg.mode === input.forced),
          '生成结果不符合游戏规则，请修改描述再试。', 422, 'rules')
        if (input.guided) {
          check(cfg.theme === input.base.theme && cfg.item === input.base.item,
            '生成结果与所选风格或目标物不符，请仅补充数值要求。', 422, 'rules')
          check(cfg.mode !== 'avoid' || cfg.target === input.base.target,
            '生存玩法没有收集目标，请调整时长、生命数或速度。', 422, 'rules')
        }
        check(probe || ruleKeys.every(key=>fields.includes(key) || cfg[key] === input.base[key]),
          '生成结果包含未要求的改动。', 422, 'rules')
        check(!['edit','remix'].includes(input.kind) || changed(cfg, input.base),
          '没有产生有效改动，请换一种描述。', 422, 'unchanged')
        check(!requiredMode || cfg.mode === requiredMode, '生成结果未保留指定玩法。', 422, 'rules')
        usage.validated = 1
        if (call.pricing) {
          const points = stagePoints(call.pricing,usage,'success')
          check(points != null,'上游未提供有效的 Token 用量。',502,'usage')
          charge += points
        }
        if (attempt < stages.length) {
          transaction(()=>finishCall('success'))
          call = null
          const next = {...input,agent:stages[attempt],proposal:cfg,fields}
          call = transaction(()=>{
            check(one("SELECT id FROM jobs WHERE id=? AND status='pending'",id),
              '任务已经失效。',409,'interrupted')
            checkTeam()
            return startCall(id,attempt+1,owner,row,next,Date.now(),groups[attempt])
          })
          attempt++
          continue
        }
        break
      }
      transaction(() => {
        check(account(owner).enabled, '该账号已停用。', 403, 'disabled')
        checkTeam()
        const written = run(`UPDATE jobs SET status='success',result=?,duration=?,input=?,output=?,price=?
          WHERE id=? AND status='pending'`, JSON.stringify(cfg), Date.now() - now, usage.input, usage.output, charge, id)
        check(written.changes, '任务已经失效。', 409, 'interrupted')
        finishCall('success')
        if (!probe) post(owner, -charge, 'generate', name, owner, {job: id})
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
