'use strict'

const {today, day} = require('./store.cjs')
const {check, integer} = require('./common.cjs')
const {amount} = require('./pricing.cjs')
const risk = require('./risk.cjs')

// Team job rows store only the final call's usage. Never present a partial
// sum as a total. Older jobs without call records retain their original data.
function jobUsage(job, column) {
  return `CASE WHEN ${job}.team IS NULL THEN ${job}.${column} ELSE (
    SELECT CASE WHEN count(*)=0 THEN ${job}.${column}
      WHEN count(s.${column})=count(*) THEN sum(s.${column}) END
    FROM calls s WHERE s.job=${job}.id) END`
}

function overview({one, all}, period) {
  const days = [7,14,30].includes(+period) ? +period : 7
  const start = today() - (days - 1) * day
  const filter = " FROM jobs WHERE created>=? AND kind<>'probe'"
  const totals = one(`SELECT count(*) calls, count(DISTINCT owner) active,
    count(*) FILTER(WHERE status='success') success, count(*) FILTER(WHERE status='failed') failed,
    count(*) FILTER(WHERE status='pending') pending, coalesce(sum(price) FILTER(WHERE status='success'),0) points,
    CASE WHEN count(input)=count(*) THEN sum(input) END input,
    CASE WHEN count(output)=count(*) THEN sum(output) END output,
    round(avg(duration)) duration FROM (
      SELECT owner,status,price,duration,${jobUsage('jobs','input')} input,${jobUsage('jobs','output')} output
      ${filter})`, start)
  const users = one('SELECT count(*) total, count(*) FILTER(WHERE created>=?) fresh FROM accounts', start)
  const series = all(`SELECT (created-?)/? slot, count(*) calls,
    count(*) FILTER(WHERE status='success') success, count(*) FILTER(WHERE status='failed') failed,
    coalesce(sum(price) FILTER(WHERE status='success'),0) points` + filter + ' GROUP BY slot', start, day, start)
  const trend = Array.from({length: days}, (_, slot) => ({date: start + slot * day,
    calls: 0, success: 0, failed: 0, points: 0, ...series.find(item => item.slot === slot)}))
  const ranking = all(`SELECT model, (SELECT name FROM models m WHERE m.id=jobs.model) name, count(*) calls,
    coalesce(sum(price) FILTER(WHERE status='success'),0) points` + filter + ' GROUP BY model ORDER BY calls DESC LIMIT 6', start)
  const costs = summarize({all},costQuery(new URLSearchParams({days})))
  return {days, totals, users, trend, ranking, costs}
}

const lists = {
  reviews: {
    jobKey: 'a.id',
    fields: `a.id,a.release,a.snapshot,a.status,a.reason,a.created,a.decided,u.name username,u.enabled,
      b.name actor,(SELECT count(*) FROM reports r WHERE r.review=a.id AND r.resolved IS NULL) reports`,
    from: 'reviews a JOIN accounts u ON u.id=a.owner LEFT JOIN accounts b ON b.id=a.actor',
    search: "u.name||' '||json_extract(a.snapshot,'$.title')", filter: 'a.status'
  },
  risk: {
    fields: `a.id,a.name,a.risk_group,a.risk_version,a.suspended,a.cooldown_until,
      (SELECT count(*) FROM risk_decisions WHERE owner=a.id AND created>:since
        AND status='reject' AND reason='unrelated') rejected,
      (SELECT count(*) FROM jobs WHERE owner=a.id AND kind<>'probe' AND created>=:start) used`,
    from:'accounts a',search:'a.name'
  },
  users: {
    fields: `a.id,a.name,a.role,a.balance,a.enabled,a.created,
      (SELECT count(*) FROM jobs WHERE owner=a.id AND kind<>'probe') calls,
      (SELECT coalesce(sum(price),0) FROM jobs WHERE owner=a.id AND status='pending') held`,
    from: 'accounts a', search: 'a.name', filter: 'a.enabled'
  },
  jobs: {
    jobKey: 'a.id',
    fields: `a.id,a.owner,u.name username,a.kind,a.model,a.name,
      coalesce((SELECT group_concat('compute:'||s.compute_group,' → ' ORDER BY s.attempt)
        FROM calls s WHERE s.job=a.id),a.channel) channel,
      coalesce((SELECT group_concat(s.compute_upstream,' → ' ORDER BY s.attempt)
        FROM calls s WHERE s.job=a.id),a.upstream) upstream,a.price,
      a.status,a.reason,a.created,a.duration,${jobUsage('a','input')} input,${jobUsage('a','output')} output,
      a.quote_revision,a.policy_revision,a.policy_group,
      CASE WHEN c.cost_pico IS NULL THEN 'unknown' ELSE 'known' END cost_status,c.cost_pico,c.currency`,
    from: 'jobs a JOIN accounts u ON u.id=a.owner LEFT JOIN calls c ON c.job=a.id AND c.attempt=1', search: "u.name||' '||a.name||' #'||a.id", filter: 'a.status'
  },
  ledger: {
    jobKey: 'a.job',
    fields: 'a.id,a.owner,u.name username,a.kind,a.delta,a.balance,a.note,b.name actor,a.job,a.created',
    from: 'ledger a JOIN accounts u ON u.id=a.owner JOIN accounts b ON b.id=a.actor',
    search: "u.name||' '||a.note||' #'||coalesce(a.job,'')", filter: 'a.kind'
  },
  audit: {
    fields: 'a.id,u.name actor,a.action,a.detail,a.created',
    from: 'audit a JOIN accounts u ON u.id=a.actor', search: "u.name||' '||a.action||' '||a.detail"
  }
}

function list({one, all}, type, params, owner = null) {
  check(Object.hasOwn(lists, type), '没有此列表。', 404)
  const {fields, from, search, filter, jobKey} = lists[type]
  const where = [], args = []
  const add = (clause, value) => { where.push(clause); args.push(value) }
  if (owner) add('a.owner=?', owner)
  const query = (params.get('q') || '').trim()
  // A displayed #number identifies the job itself, even on the ledger.
  if (jobKey && /^#\d+$/.test(query)) add(jobKey + '=?', query.slice(1))
  else if (query) add('instr(lower(' + search + '),lower(?))>0', query.slice(0, 80))
  if (type === 'reviews' && params.get('filter') === 'reported') {
    check(!owner)
    where.push('EXISTS (SELECT 1 FROM reports r WHERE r.review=a.id AND r.resolved IS NULL)')
  } else if (filter && params.get('filter')) add(filter + '=?', params.get('filter'))
  if (type==='risk' && params.get('filter')==='restricted')
    add('(a.suspended=1 OR a.cooldown_until>?)',Date.now())
  if (params.get('days')) add('a.created>=?', today() - (integer(+params.get('days'), 1, 365) - 1) * day)
  const source = ' FROM ' + from + (where.length ? ' WHERE ' + where.join(' AND ') : '')
  const total = one('SELECT count(*) n' + source, ...args).n
  const size = integer(+(params.get('size') || 12), 1, 100)
  const page = Math.min(Math.max(1, Math.ceil(total / size)), integer(+(params.get('page') || 1), 1, 10000000))
  const rows = all('SELECT ' + fields + source + ' ORDER BY a.id DESC LIMIT ? OFFSET ?',
    ...(type==='risk'?[{start:today(),since:Date.now()-day}]:[]),...args, size, (page - 1) * size)
  if (type === 'reviews') for (const row of rows) {
    const snapshot = JSON.parse(row.snapshot)
    row.listed = snapshot.listed === true
    delete row.snapshot
    if (owner) {
      delete row.reports
      delete row.username
      delete row.enabled
      row.title = snapshot.title
      row.v = snapshot.v
      if (row.status === 'approved') row.url = '/play/' + snapshot.id
    } else row.snapshot = snapshot
  }
  if (owner) for (const row of rows) {
    delete row.actor
    delete row.upstream
    delete row.channel
    delete row.quote_revision
    delete row.policy_group
    delete row.policy_revision
    delete row.cost_status
    delete row.cost_pico
    delete row.currency
    if (row.kind === 'adjust') row.note = '管理员调整'
  }
  return {rows, total, size, page}
}
// The job records the first route. Later stages can use different groups.
// Read call snapshots, never the current (editable) group or account.
const callChannel = "coalesce('compute:'||c.compute_group,j.channel)"
const callUpstream = 'coalesce(c.compute_upstream,j.upstream)'
// Keep one unknown row for historical jobs that predate call tracking.
function costQuery(params) {
  const where = [], args = []
  function add(clause,value) { where.push(clause); args.push(value) }
  const q = (params.get('q') || '').trim()
  if (/^#?\d+$/.test(q)) add('j.id=?',q.replace('#',''))
  else if (q) add(`instr(lower(j.name||' '||${callUpstream}||' '||u.name),lower(?))>0`,q.slice(0,80))
  if (params.get('channel')) add(callChannel+'=?',params.get('channel'))
  if (params.get('model')) add('j.model=?',integer(+params.get('model'),1))
  if (params.get('days')) add('coalesce(c.started,j.created)>=?',today()-(integer(+params.get('days'),1,365)-1)*day)
  if (params.get('filter')) add('coalesce(c.status,j.status)=?',params.get('filter'))
  if (params.get('type')==='probe') where.push("j.kind='probe'")
  if (params.get('type')==='creator') where.push("j.kind<>'probe'")
  if (params.get('type')==='unknown') where.push('c.cost_pico IS NULL')
  if (params.get('type')==='review') where.push("c.posted_pico IS NULL AND c.reserved_pico IS NOT NULL AND c.status<>'pending'")
  const source = ` FROM jobs j JOIN accounts u ON u.id=j.owner
    LEFT JOIN calls c ON c.job=j.id LEFT JOIN purchase_prices p ON p.id=c.purchase
    LEFT JOIN ledger l ON l.job=j.id` + (where.length ? ' WHERE '+where.join(' AND ') : '')
  const fields = `SELECT j.id job,j.model,j.name,u.name username,j.kind,
    ${callChannel} channel,${callUpstream} upstream,c.agent_role,c.compute_group,c.compute_points,
    json_extract(c.compute_rule,'$.id') compute_pricing_id,
    json_extract(c.compute_rule,'$.revision') compute_pricing_revision,
    json_extract(c.compute_rule,'$.unit') compute_unit,
    json_extract(c.compute_rule,'$.billing_event') compute_event,
    json_extract(c.compute_rule,'$.price') compute_price,
    json_extract(c.compute_rule,'$.input_rate') compute_input_rate,
    json_extract(c.compute_rule,'$.output_rate') compute_output_rate,
    j.quote_revision,j.policy_revision,j.policy_group,j.price,l.id ledger,l.delta,c.attempt,c.purchase,c.response_id,c.response_model,
    CASE WHEN c.id IS NULL THEN j.input ELSE c.input END input,
    CASE WHEN c.id IS NULL THEN j.output ELSE c.output END output,c.cache_read,c.cache_write,
    coalesce(c.started,j.created) created,coalesce(c.duration,j.duration) duration,
    coalesce(c.status,j.status) status,c.reason,j.reason job_reason,
    c.id call,c.reserved_pico,c.posted_pico,c.reviewed,c.anomaly,c.budget_revision,
    c.currency,c.cost_pico,c.usage_invalid,json_extract(p.terms,'$.billing') billing,p.terms`
  return {source,args,sql:fields+source+' ORDER BY j.id DESC,c.attempt DESC'}
}
function summarize(store,{source,args}) {
  const sums = new Map()
  let total=0, unknown=0
  for (const r of store.all('SELECT j.kind,c.status,c.cost_pico,c.currency'+source,...args)) {
    total++
    if (r.cost_pico == null) { unknown++; continue }
    if (!sums.has(r.currency)) sums.set(r.currency,{total:0n,success:0n,failed:0n,probe:0n})
    const group = sums.get(r.currency)
    group.total += BigInt(r.cost_pico)
    group[r.kind==='probe'?'probe':r.status] += BigInt(r.cost_pico)
  }
  const currencies = Array.from(sums,([currency,s])=>({
    currency,total:amount(s.total),success:amount(s.success),failed:amount(s.failed),probe:amount(s.probe)
  }))
  return {total,unknown,currencies}
}
function costs(store,params) {
  const query = costQuery(params)
  const summary = summarize(store,query)
  const size = integer(+(params.get('size') || 12),1,100)
  const page = Math.min(Math.max(1,Math.ceil(summary.total/size)),integer(+(params.get('page') || 1),1,10000000))
  const rows = store.all(query.sql+' LIMIT ? OFFSET ?',...query.args,size,(page-1)*size)
  for (const row of rows) {
    row.amount = amount(row.cost_pico)
    row.reserved = amount(row.reserved_pico)
    row.posted = amount(row.posted_pico)
    row.terms = JSON.parse(row.terms)
  }
  const channels = store.all(`SELECT DISTINCT ${callChannel} channel FROM jobs j
    LEFT JOIN calls c ON c.job=j.id ORDER BY channel`).map(r=>r.channel)
  const models = store.all('SELECT id,name FROM models ORDER BY name')
  return {...summary,page,size,rows,channels,models}
}
function* costCsv(store,params) {
  const {sql,args} = costQuery(params)
  const quote = value => {
    const s = String(value ?? '')
    return '"'+(/^\s*[=+@-]/.test(s)?"'":'')+s.replace(/"/g,'""')+'"'
  }
  yield '\uFEFF任务号,调用序号,北京时间,账号,渠道,模型编号,模型,请求模型,响应模型,上游响应编号,合同模型,类型,结果,原因,耗时毫秒,输入,输出,缓存读,缓存写,采购版本,币种,估算成本,积分报价版本,任务单价,任务流水号,任务扣分,调用编号,预算版本,预留上限,预算入账,已核销,风控策略版本,账号分组,协作职位,算力分组编号,计费规则编号,计费规则版本,计费单位,计量时点,阶段积分上限,每百万输入积分,每百万输出积分,阶段计量积分\r\n'
  for (const r of store.db.prepare(sql).iterate(...args)) {
    yield [r.job,r.attempt,new Date(r.created+28800000).toISOString().slice(0,19).replace('T',' '),
      r.username,r.channel,r.model,r.name,r.upstream,r.response_model,r.response_id,r.billing,
      r.kind,r.status,r.reason??(r.status==='failed'?r.job_reason:null),r.duration,r.input,r.output,r.cache_read,r.cache_write,r.purchase,
      r.currency,amount(r.cost_pico) ?? '待核对',r.quote_revision,r.price,r.ledger,-(r.delta ?? 0),
      r.call,r.budget_revision,amount(r.reserved_pico),amount(r.posted_pico),r.reviewed==null?'否':'是',
      r.policy_revision,risk.groupNames[r.policy_group],r.agent_role,r.compute_group,r.compute_pricing_id,
      r.compute_pricing_revision,r.compute_unit,r.compute_event,r.compute_price,r.compute_input_rate,
      r.compute_output_rate,r.compute_points]
      .map(quote).join(',')+'\r\n'
  }
}
function riskCosts(store,start){
  // Use the existing call ledger. Do not add different currencies or substitute
  // a zero estimate for an unknown amount, including after reconciliation.
  const groups=new Map()
  const rows=store.db.prepare(`SELECT j.kind,c.currency,c.status,c.reserved_pico,c.posted_pico,c.cost_pico
    FROM jobs j JOIN calls c ON c.job=j.id WHERE j.created>=? AND j.kind<>'probe'
    ORDER BY j.kind,c.currency`)
  for(const c of rows.iterate(start)){
    const key=c.kind+'-'+c.currency
    if(!groups.has(key))groups.set(key,{kind:c.kind,currency:c.currency,estimated:null,posted:null,
      unknown:0,review:0,pending:0})
    const group=groups.get(key)
    if(c.cost_pico===null)group.unknown++
    else group.estimated=(group.estimated??0n)+BigInt(c.cost_pico)
    if(c.posted_pico!==null)group.posted=(group.posted??0n)+BigInt(c.posted_pico)
    else if(c.status==='pending')group.pending++
    else if(c.reserved_pico!==null)group.review++
  }
  return Array.from(groups.values(),g=>({...g,estimated:amount(g.estimated),posted:amount(g.posted)}))
}
function riskReport(store,params){
  const now=Date.now(),start=today(now)
  const todayRows=store.all(`SELECT kind,
    count(*) FILTER(WHERE status='reject') rejected,
    count(*) FILTER(WHERE status='clarify') clarified,
    count(*) FILTER(WHERE status='unsupported') unsupported,
    count(*) FILTER(WHERE status='confirm') confirmed_preview,
    count(*) FILTER(WHERE status='local') local,
    count(*) FILTER(WHERE status IN ('success','pending','failed')) admitted,
    count(*) FILTER(WHERE status='success') success
    FROM (SELECT kind,status FROM risk_decisions WHERE created>=?
      UNION ALL SELECT kind,status FROM jobs WHERE kind<>'probe' AND created>=?) GROUP BY kind`,start,start)
  const retried=store.all(`SELECT d.kind,count(DISTINCT d.owner) n FROM risk_decisions d
    WHERE d.created>=? AND d.status='reject' AND EXISTS (
      SELECT 1 FROM jobs j WHERE j.owner=d.owner AND j.kind=d.kind
      AND j.created>d.created AND j.created<=d.created+300000) GROUP BY d.kind`,start)
  for(const row of todayRows)row.retried=retried.find(r=>r.kind===row.kind)?.n??0
  return {...risk.current(store),...list(store,'risk',params),today:todayRows,now,costs:riskCosts(store,start),
    names:risk.groupNames,daily:store.config().daily,online:store.config().online,
    models:store.all('SELECT id,name,revision,enabled FROM models ORDER BY id')}
}
module.exports = {overview, list, costs, costCsv, riskReport}
