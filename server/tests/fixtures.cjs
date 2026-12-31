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
