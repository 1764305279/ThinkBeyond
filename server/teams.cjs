'use strict'

const {check,integer,string,flag} = require('./common.cjs')
const {modelId} = require('./providers.cjs')

// A team runs one to three specialists in the saved order, then the lead.
// The shared model sets the retail price of the whole job, not of each stage.
module.exports = function teams({one,all,run,model,agentSettings,agentContext,agentRole,channelState,audit,digest}) {
  function load(row) {
    if (!row) return null
    const roles = JSON.parse(row.roles)
    const m = model(row.model)
    const channel = m && channelState(m.channel)
    const lead = agentSettings().main_role
    const ready = !!(m?.enabled && modelId(m.upstream) && channel.ready &&
      agentRole(lead)?.enabled && roles.length && roles.every(id=>agentRole(id)?.enabled))
    return {...row,roles,ready}
  }
  const rows = () => all('SELECT * FROM agent_teams ORDER BY id').map(load)
  function adminTeams(teamModels) {
    return {teams:rows(),teamModels}
  }
  function saveTeam(actor,body) {
    const name = string(body.name,32)
    const description = string(body.description ?? '',120,0)
    const id = body.id == null ? null : integer(body.id,1)
    const enabled = flag(body.enabled)
    const m = model(integer(body.model,1))
    const roles = body.roles
    check(m && (!enabled || (m.enabled && modelId(m.upstream) && channelState(m.channel).ready)),
      '请选择已上架且渠道就绪的执行模型。')
    check(Array.isArray(roles) && roles.length >= 1 && roles.length <= 3 && new Set(roles).size===roles.length,
      '请选择一至三个不同的协作职位。')
    for (const key of roles) {
      const role = agentRole(string(key,48))
      check(role && key===role.id && !role.system && (!enabled || role.enabled),'协作职位无效或已停用。')
    }
    check(!one('SELECT id FROM agent_teams WHERE name=? AND id<>?',name,id??0),'团队名称已使用。',409)
    const values = [name,description,m.id,JSON.stringify(roles),enabled]
    if (id) {
      const result = run(`UPDATE agent_teams SET name=?,description=?,model=?,roles=?,enabled=?,
        revision=revision+1 WHERE id=? AND revision=?`,...values,id,integer(body.revision,1))
      check(result.changes,'团队已变更，请刷新后再操作。',409)
    } else {
      check(body.revision==null,'未找到团队。',404)
      run('INSERT INTO agent_teams(name,description,model,roles,enabled,revision) VALUES(?,?,?,?,?,1)',...values)
    }
    audit(actor,id?'编辑编排团队':'新增编排团队',name+' · '+(enabled?'启用':'停用')+' · '+roles.join(' → '))
  }
  function plan(row) {
    const m = model(row.model)
    const lead = agentContext(agentSettings().main_role)
    lead.roles = row.roles.map(id=>lead.roles.find(role=>role.id===id))
    const stages = [...row.roles.map(agentContext),lead]
    // A quote is invalidated by any change to the actual instructions, team,
    // model, price or channel. Never expose private prompts in the public list.
    const revision = digest(JSON.stringify([row.id,row.revision,m.id,m.revision,channelState(m.channel).revision,stages]))
    const {id,name,description} = row
    return {model:m,stages,public:{id,name,description,price:m.price,revision,members:stages.map(r=>r.name)}}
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
