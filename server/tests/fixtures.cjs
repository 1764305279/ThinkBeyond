'use strict'

const {configure}=require('../budget.cjs')
const {pricing,currentPrice}=require('../pricing.cjs')

// Explicit fictional purchase contracts for tests that exercise other features.
function fund(store,actor,prices=true) {
  store.transaction(()=>{
    const routes=Object.fromEntries(store.channelList().map(c=>[c.id,'1000']))
    for (const currency of ['CNY','USD']) {
      if (!store.one('SELECT 1 FROM budgets WHERE currency=?',currency))
        configure(store,{currency,revision:0,single:'100',account:'1000',day:'1000',month:'1000',
          channels:routes,note:'虚构额度'},actor,routes)
    }
    if (prices) for (const m of store.models()) {
      if (!currentPrice(store,m)) pricing(store,{model:m.id,revision:m.revision,previous:null,
        billing:'fixture',currency:'CNY',unit:'call',event:'response',perCall:'1',note:'虚构合同'},actor)
    }
  })
}
module.exports={fund}

// Pre-budget Agent v4/v5 stores had a different migration history.
module.exports.restoreAgentOnlySchema = function(db) {
  db.exec(`ALTER TABLE jobs DROP COLUMN team_revision;
    ALTER TABLE jobs DROP COLUMN team;
    ALTER TABLE calls DROP COLUMN agent_role;
    DROP TABLE agent_teams;
    DROP TABLE risk_decisions;
    ALTER TABLE jobs DROP COLUMN policy_group;
    ALTER TABLE jobs DROP COLUMN policy_revision;
    DROP TABLE risk_policies;
    ALTER TABLE accounts DROP COLUMN risk_group;
    ALTER TABLE accounts DROP COLUMN risk_version;
    ALTER TABLE accounts DROP COLUMN cooldown_until;
    ALTER TABLE accounts DROP COLUMN suspended;
    ALTER TABLE accounts DROP COLUMN risk_reset;
    DROP TABLE budgets;
    DROP INDEX calls_period;
    DROP INDEX calls_anomaly;
    ALTER TABLE calls DROP COLUMN budget_revision;
    ALTER TABLE calls DROP COLUMN reserved_pico;
    ALTER TABLE calls DROP COLUMN posted_pico;
    ALTER TABLE calls DROP COLUMN anomaly;
    ALTER TABLE calls DROP COLUMN reviewed;
    ALTER TABLE calls DROP COLUMN pause_revision;`)
}
