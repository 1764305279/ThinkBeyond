'use strict'

const {check,integer,string}=require('./common.cjs')
const {digest,day}=require('./store.cjs')

const groupNames={default:'默认',free:'免费',standard:'普通付费',premium:'高级'}
const tasks=['create','edit','remix']
const minute=60000
function current(store){
  const row=store.one('SELECT revision,rules FROM risk_policies ORDER BY revision DESC LIMIT 1')
  return {revision:row.revision,...JSON.parse(row.rules)}
}
function member(store,owner){
  return store.one(`SELECT risk_group,risk_version,cooldown_until,suspended,risk_reset
    FROM accounts WHERE id=?`,owner)
}
function validateRule(store,group,rule){
  check(typeof group==='string' && Object.hasOwn(groupNames,group) && rule && typeof rule==='object',
    '请选择有效分组。')
  check(Array.isArray(rule.tasks) && new Set(rule.tasks).size===rule.tasks.length &&
    rule.tasks.every(k=>tasks.includes(k)),'请选择开放的任务。')
  const allowAll=rule.models===null && group==='default'
  check(allowAll || Array.isArray(rule.models),'请明确授权模型。')
  const ids=new Set()
  const models=allowAll?null:rule.models.map(m=>{
    const id=integer(m?.id,1)
    const revision=integer(m.revision,1)
    check(!ids.has(id) && store.model(id)?.revision===revision,'模型重复或已变更，请刷新后重新选择。')
    ids.add(id)
    return {id,revision}
  })
  return {minute:integer(rule.minute,1,10),daily:integer(rule.daily,1,10000),
    chars:integer(rule.chars,1,240),tasks:rule.tasks,models}
}
function change(store,body,actor){
  check(store.account(actor)?.role==='admin','仅管理员可操作。',403)
  const {revision,...rules}=current(store)
  check(revision===body.revision,'风控策略已更新，请刷新后再操作。',409)
  return {revision,rules,note:string(body.note,80,2)}
}
// Both writes are called inside the same BEGIN IMMEDIATE boundary as settings.
function configure(store,body,actor){
  const {revision,rules,note}=change(store,body,actor)
  let action
  if(Object.hasOwn(body,'group')){
    rules.groups[body.group]=validateRule(store,body.group,body.rule)
    action='调整'+groupNames[body.group]+'组'
  }else{
    rules.threshold=integer(body.threshold,2,30)
    rules.cooldown=integer(body.cooldown,1,60)
    action='调整冷却规则'
  }
  const next=revision+1
  store.run('INSERT INTO risk_policies(revision,rules,actor,note,created) VALUES(?,?,?,?,?)',
    next,JSON.stringify(rules),actor,note,Date.now())
  store.audit(actor,action,'AI 风控 #'+next+' · '+note)
  return {revision:next}
}
function review(store,body,actor){
  const {revision,note}=change(store,body,actor)
  const owner=integer(body.owner,1)
  const row=member(store,owner)
  check(row,'未找到账号。',404)
  check(body.version===row.risk_version,'账号风控状态已更新，请刷新。',409)
  let action
  if(body.action==='assign'){
    check(typeof body.group==='string' && Object.hasOwn(groupNames,body.group),'请选择有效分组。')
    store.run('UPDATE accounts SET risk_group=?,risk_version=risk_version+1 WHERE id=?',body.group,owner)
    action='分组 '+groupNames[row.risk_group]+' → '+groupNames[body.group]
  }else if(body.action==='pause'){
    store.run('UPDATE accounts SET suspended=1,risk_version=risk_version+1 WHERE id=?',owner)
    action='暂停云端权限'
  }else{
    check(body.action==='release','无效的复核操作。')
    // Ignore old strikes without deleting audit evidence or today's generation counts.
    store.run(`UPDATE accounts SET suspended=0,cooldown_until=0,risk_version=risk_version+1,
      risk_reset=(SELECT coalesce(max(id),0) FROM risk_decisions WHERE owner=?) WHERE id=?`,owner,owner)
    action='解除云端限制'
  }
  store.audit(actor,action,'账号 #'+owner+' · AI 风控 #'+revision+' · '+note)
  return {ok:true}
}
function restriction(row,now){
  if(row.suspended)return {code:'suspended',message:'云端生成已暂停，请联系管理员复核。仍可编辑和试玩。'}
  if(row.cooldown_until>now){
    const time=new Date(row.cooldown_until+8*3600000).toISOString().slice(0,19).replace('T',' ')
    return {code:'cooldown',message:'云端生成暂时限速，北京时间 '+time+' 恢复。仍可编辑和试玩。'}
  }
  return null
}
function allowed(rule,model){
  return rule.models===null || rule.models.some(m=>m.id===model.id && m.revision===model.revision)
}
function catalog(store,user,settings){
  const models=store.catalog()
  // The model is still the scope of authorization for a grouped team, but its
  // legacy channel need not be configured when all stages use custom routes.
  const teamModels=store.models().filter(m=>m.enabled)
  if(!user)return {models,teams:settings.online?store.publicTeams(teamModels):[],daily:settings.daily}
  const row=member(store,user.id)
  const rule=current(store).groups[row.risk_group]
  const permitted=models.filter(m=>allowed(rule,m))
  const teams=settings.online && rule.tasks.length && !restriction(row,Date.now()) ?
    store.publicTeams(teamModels.filter(m=>allowed(rule,m))) : []
  return {models:permitted,teams,daily:Math.min(settings.daily,rule.daily),
    minute:rule.minute,chars:rule.chars,tasks:rule.tasks,restriction:restriction(row,Date.now())?.message??''}
}
function authorize(row,rule,input,model,now){
  const block=restriction(row,now)
  if(block)check(false,block.message,block.code==='cooldown'?429:403,block.code)
  check(rule.tasks.includes(input.kind),'该账号未开放此云端任务，仍可编辑和试玩。',403,'scope')
  check(allowed(rule,model),'该账号未获此团队授权，请重新选择。',403,'model')
  check(input.prompt.length<=rule.chars,'云端描述最多 '+rule.chars+' 字，请缩短后重试。',400,'length')
}
// Only direct API submissions reach this point. Do not upload offline editor decisions.
function observe(store,owner,request,decision,policy,row,now){
  const recorded=store.run(`INSERT INTO risk_decisions(owner,request_hash,kind,status,reason,revision,created)
    VALUES(?,?,?,?,?,?,?) ON CONFLICT(owner,request_hash) DO NOTHING`,
    owner,digest(request),decision.kind,decision.status,decision.reason,policy.revision,now)
  if(decision.status!=='reject' || decision.reason!=='unrelated')return decision
  const block=restriction(row,now)
  if(block)return {...decision,message:block.message}
  if(!recorded.changes)return decision
  const strikes=store.one(`SELECT count(*) n FROM risk_decisions WHERE owner=? AND created>? AND id>?
    AND created>=? AND status='reject' AND reason='unrelated'`,owner,now-minute,row.risk_reset,row.cooldown_until).n
  if(strikes<policy.threshold)return decision
  // A new burst within one day of a completed cooldown needs human review.
  if(row.cooldown_until>0 && row.cooldown_until>now-day)row.suspended=1
  else row.cooldown_until=now+policy.cooldown*minute
  store.run(`UPDATE accounts SET suspended=?,cooldown_until=?,risk_version=risk_version+1,
    risk_reset=? WHERE id=?`,row.suspended,row.cooldown_until,recorded.lastInsertRowid,owner)
  return {...decision,message:restriction(row,now).message}
}
module.exports={current,member,configure,review,authorize,observe,catalog,groupNames}
