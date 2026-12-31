'use strict'

const {check,integer,string}=require('./common.cjs')
const {amount,ceiling,estimate}=require('./pricing.cjs')
const {maxOutput}=require('./providers.cjs')
const {today}=require('./store.cjs')

const denied='采购预算不足或渠道待核对，可切换本地规则。'
const requireRoom=ok=>check(ok,denied,429,'budget')
function pico(value) {
  check(typeof value==='string' && /^\d{1,12}(?:\.\d{1,12})?$/.test(value),'请填写非负金额，最多 12 位整数、12 位小数。')
  const [whole,part='']=value.split('.')
  return BigInt(whole+part.padEnd(12,'0'))
}

function configure(store,body,actor,channels) {
  const {currency,revision}=body
  check(typeof currency==='string' && Intl.supportedValuesOf('currency').includes(currency),'请使用有效的三位币种代码。')
  const note=string(body.note,80,2)
  const old=store.one('SELECT revision FROM budgets WHERE currency=?',currency)
  check((old?.revision??0)===revision,'预算已更新，请刷新后操作。',409)
  const limits={}
  for (const k of ['single','account','day','month']) limits[k]=amount(pico(body[k]))
  check(body.channels && typeof body.channels==='object' && !Array.isArray(body.channels))
  limits.channels={}
  for (const [name,value] of Object.entries(body.channels)) {
    check(Object.hasOwn(channels,name),'渠道无效。')
    limits.channels[name]=amount(pico(value))
  }
  store.run(`INSERT INTO budgets VALUES(?,?,?) ON CONFLICT(currency)
    DO UPDATE SET limits_json=excluded.limits_json,revision=excluded.revision`,
    currency,revision+1,JSON.stringify(limits))
  store.audit(actor,'调整采购预算',currency+' #'+(revision+1)+' · '+JSON.stringify(limits)+' · '+note)
  return {revision:revision+1}
}

// The call row is the only reservation. Select one mutually exclusive bucket
// from its state, including after maintenance marks an abandoned job failed.
function snapshot(store,row,owner,now) {
  const {currency,revision}=row
  const limits=JSON.parse(row.limits_json)
  const day=today(now)
  const date=new Date(day+28800000)
  const month=Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),1)-28800000
  const scopes=new Map()
  function scope(name,limit) {
    if (!scopes.has(name)) scopes.set(name,{scope:name,limit,confirmed:0n,pending:0n,review:0n})
    return scopes.get(name)
  }
  const site=scope('day',limits.day), monthly=scope('month',limits.month)
  const account=id=>scope('account:'+id,limits.account)
  const channel=name=>scope('channel:'+name,limits.channels[name]??'0')
  if (owner) account(owner)
  for (const key of Object.keys(limits.channels)) channel(key)
  const paused=new Set()
  for (const c of store.db.prepare(`SELECT j.owner,j.channel,c.started,c.status,c.reserved_pico,
      c.posted_pico,c.anomaly,c.cost_pico FROM calls c JOIN jobs j ON j.id=c.job
      WHERE c.currency=? AND c.started>=?`).iterate(currency,month)) {
    const bucket=c.posted_pico!=null?'confirmed':c.status==='pending'?'pending':'review'
    let value=BigInt(c.posted_pico??c.reserved_pico??0)
    if (c.anomaly && bucket==='review' && c.cost_pico!=null && BigInt(c.cost_pico)>value)
      value=BigInt(c.cost_pico)
    // A legacy call with no upper bound needs a bill before this route can resume.
    if (c.posted_pico==null && c.reserved_pico==null) paused.add(c.channel)
    monthly[bucket]+=value
    if (c.started<day) continue
    for (const s of [site,channel(c.channel),account(c.owner)]) s[bucket]+=value
  }
  for (const c of store.all(`SELECT DISTINCT j.channel FROM calls c JOIN jobs j ON c.job=j.id
      WHERE c.anomaly=1 AND c.currency=? AND (c.reviewed IS NULL OR c.pause_revision=?)`,currency,revision))
    paused.add(c.channel)
  for (const s of scopes.values()) {
    const used=s.confirmed+s.pending+s.review, limit=pico(s.limit)
    s.remaining=amount(used>=limit?0n:limit-used)
    s.state=used>=limit?'paused':used*5n>=limit*4n?'warning':'ok'
    for (const k of ['confirmed','pending','review']) s[k]=amount(s[k])
  }
  return {currency,revision,limits,paused:[...paused],scopes:[...scopes.values()]}
}

function budgets(store) {
  return store.all('SELECT * FROM budgets ORDER BY currency').map(row=>snapshot(store,row))
}

function reserveBudget(store,owner,row,input,channel,purchase,now) {
  // Operator-managed compute groups are already governed by their point
  // pricing rule. Procurement budgets apply to the legacy model/channel path.
  if ((row.channel==='sandbox' && !channel.url) || row.channel?.startsWith('compute:')) return {cap:null,revision:null}
  const cap=ceiling(purchase?.terms,row,input,channel)
  requireRoom(cap!=null)
  const policy=store.one('SELECT * FROM budgets WHERE currency=?',purchase.terms.currency)
  requireRoom(policy)
  const {limits,paused,scopes}=snapshot(store,policy,owner,now)
  requireRoom(!paused.includes(row.channel) && cap<=pico(limits.single) && Object.hasOwn(limits.channels,row.channel))
  const names=['day','month','account:'+owner,'channel:'+row.channel]
  for (const name of names) {
    const s=scopes.find(s=>s.scope===name)
    requireRoom(s && s.state!=='paused' && cap<=pico(s.remaining))
  }
  return {cap:String(cap),revision:policy.revision}
}

function settle(terms,usage,status,cap) {
  const cost=cap!=null && !usage.complete?null:estimate(terms,usage,status)
  if (cap==null) return {cost,posted:null,anomaly:0}
  const anomaly=!!usage.inconsistent || usage.output>maxOutput ||
    (terms.unit==='million' && usage.input>terms.inputLimit) || (cost!=null && BigInt(cost)>BigInt(cap))
  const posted=usage.complete && !anomaly?cost:null
  return {cost,posted,anomaly:Number(anomaly)}
}

function reconcile(store,body,actor) {
  const call=integer(body.call,1,Number.MAX_SAFE_INTEGER)
  const value=String(pico(body.amount)), note=string(body.note,80,2)
  const c=store.one('SELECT * FROM calls WHERE id=?',call)
  check(c && c.currency && c.status!=='pending','调用未结束或无计价币种。',409)
  if (c.reviewed!=null) {
    check(c.posted_pico===value,'该调用已按其他金额核销。',409)
    return {ok:true}
  }
  const excess=c.reserved_pico!=null && BigInt(value)>BigInt(c.reserved_pico)
  const version=store.one('SELECT revision FROM budgets WHERE currency=?',c.currency)
  store.run(`UPDATE calls SET posted_pico=?,reviewed=?,anomaly=?,pause_revision=?
    WHERE id=? AND reviewed IS NULL`,value,Date.now(),Number(excess),excess?version?.revision??null:null,call)
  store.audit(actor,'核销采购调用','#'+call+' · '+amount(value)+' '+c.currency+' · '+note)
  return {ok:true}
}
module.exports={configure,budgets,reserveBudget,settle,reconcile}
