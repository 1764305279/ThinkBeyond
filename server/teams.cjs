'use strict'

const {check,integer,string,flag} = require('./common.cjs')
const {modelId} = require('./providers.cjs')

// A team runs one to three specialists in the saved order, then the lead.
// Legacy teams use one shared model. New teams may bind each stage to an
// operator-managed compute group with its own endpoint and point price.
module.exports = function teams({one,all,run,model,models,agentSettings,agentContext,agentRole,channelState,audit,digest,
  computeGroup,computeGroups}) {
  function load(row) {
    if (!row) return null
    const roles = JSON.parse(row.roles)
    const bindings = JSON.parse(row.bindings || '[]')
    const m = model(row.model)
    const channel = m && channelState(m.channel)
    const lead = agentSettings().main_role
    const stageIds = [...roles, lead]
    const bindingMap = new Map(bindings.map(b=>[b.role,b]))
    const hasBindings = bindings.length > 0
    const bindingsReady = !hasBindings || stageIds.every(id => {
      const b = bindingMap.get(id)
      const g = b && computeGroup(b.group)
      return !!(b && g?.ready)
    })
    const ready = !!(m?.enabled && (hasBindings || (modelId(m.upstream) && channel?.ready)) &&
      agentRole(lead)?.enabled && roles.length && roles.every(id=>agentRole(id)?.enabled) && bindingsReady)
    return {...row,roles,bindings,ready}
  }
  const rows = () => all('SELECT * FROM agent_teams ORDER BY id').map(load)
  function adminTeams(teamModels) {
    const computeModels = models().filter(m=>m.enabled).map(({id,name,price})=>({id,name,price}))
    return {teams:rows(),teamModels,computeGroups:computeGroups(),computeModels}
  }
  function saveTeam(actor,body) {
    const name = string(body.name,32)
    const description = string(body.description ?? '',120,0)
    const id = body.id == null ? null : integer(body.id,1)
    const enabled = flag(body.enabled)
    const m = model(integer(body.model,1))
    const roles = body.roles
    const bindings = body.bindings === undefined ? [] : body.bindings
    check(Array.isArray(bindings),'算力绑定格式有误。')
    check(m && (!enabled || (m.enabled && (bindings.length || (modelId(m.upstream) && channelState(m.channel).ready)))),
      '请选择已上架且渠道就绪的执行模型。')
    check(Array.isArray(roles) && roles.length >= 1 && roles.length <= 3 && new Set(roles).size===roles.length,
      '请选择一至三个不同的协作职位。')
    for (const key of roles) {
      const role = agentRole(string(key,48))
      check(role && key===role.id && !role.system && (!enabled || role.enabled),'协作职位无效或已停用。')
    }
    check(bindings.length === 0 || bindings.length === roles.length + 1,
      '为每个协作职位和负责人选择算力分组。')
    const seen = new Set()
    for (const binding of bindings) {
      const role = string(binding?.role,48)
      check(role===binding.role && !seen.has(role) && [...roles,agentSettings().main_role].includes(role),
        '算力分组绑定的职位无效或重复。')
      seen.add(role)
      const group = computeGroup(integer(binding?.group,1))
      check(group && (!enabled || group.ready), '请选择启用且就绪的算力分组。')
    }
    check(!bindings.length || seen.size === roles.length + 1, '请为每个协作职位和负责人绑定算力分组。')
    check(!one('SELECT id FROM agent_teams WHERE name=? AND id<>?',name,id??0),'团队名称已使用。',409)
    const values = [name,description,m.id,JSON.stringify(roles),JSON.stringify(bindings.map(({role,group})=>({role,group}))),enabled]
    if (id) {
      const result = run(`UPDATE agent_teams SET name=?,description=?,model=?,roles=?,bindings=?,enabled=?,
        revision=revision+1 WHERE id=? AND revision=?`,...values,id,integer(body.revision,1))
      check(result.changes,'团队已变更，请刷新后再操作。',409)
    } else {
      check(body.revision==null,'未找到团队。',404)
      run('INSERT INTO agent_teams(name,description,model,roles,bindings,enabled,revision) VALUES(?,?,?,?,?,?,1)',...values)
    }
    audit(actor,id?'编辑编排团队':'新增编排团队',name+' · '+(enabled?'启用':'停用')+' · '+roles.join(' → '))
  }
  function plan(row) {
    const m = model(row.model)
    const lead = agentContext(agentSettings().main_role)
    lead.roles = row.roles.map(id=>lead.roles.find(role=>role.id===id))
    const stages = [...row.roles.map(agentContext),lead]
    // Route metadata stays separate from the prompts sent to providers.
    const bindingMap = new Map(row.bindings.map(b=>[b.role,b.group]))
    const groups = row.bindings.length ? stages.map(stage=>computeGroup(bindingMap.get(stage.id))) : []
    const price = groups.length ? groups.reduce((sum,g)=>sum+g.price,0) : m.price
    const capped = groups.some(g=>g.pricing.unit==='token')
    // A quote is invalidated by any change to the actual instructions, team,
    // model, price or channel. Never expose private prompts in the public list.
    const routeRevision = groups.length ? groups.map(g=>[g.id,g.revision,g.account_id,g.accountRevision,
      g.pricing_id,g.pricing.revision]) : channelState(m.channel).revision
    const revision = digest(JSON.stringify([row.id,row.revision,m.id,m.revision,routeRevision,stages]))
    const {id,name,description} = row
    return {model:m,stages,groups,public:{id,name,description,price,revision,members:stages.map(r=>r.name),
      ...(capped ? {priceCap:true} : {})}}
  }
  function publicTeams(models) {
    const allowed = new Set(models.map(m=>m.id))
    return rows().filter(r=>r.enabled && r.ready && allowed.has(r.model)).map(r=>plan(r).public)
      .sort((a,b)=>a.price-b.price || a.id-b.id)
  }
  function resolveTeam(id,revision) {
    const row = load(one('SELECT * FROM agent_teams WHERE id=?',integer(id,1)))
    check(row?.enabled && row.ready,'团队暂不可用，请重新选择。',409,'unavailable')
    const result = plan(row)
    check(result.public.revision===revision,'团队配置或价格已变动，请核对后重新提交。',409,'stale')
    return result
  }
  return {saveTeam,publicTeams,resolveTeam,adminTeams}
}
