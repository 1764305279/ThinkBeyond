'use strict'

// A separate, in-memory sandbox. No persisted accounts, upstream calls or credentials.
const {today, day} = require('./store.cjs')
function seed(store) {
  const {run, insertUser, post, models, transaction} = store
  return transaction(() => {
    run('UPDATE settings SET gift=100')
    const admin = insertUser('演示管理员', 'disabled', 'admin', 120, null)
    const users = ['晚风','小宇宙','橘子海','光年','飞鸟','北极星','木棉','白鲸','纸飞船','星河','山茶','云雀','云帆','拾光','星岛','木星']
      .map((name,i) => {
        const id = insertUser(name, 'disabled', 'user', 500, admin)
        const time = today() - (46 - i) * day
        run('UPDATE accounts SET created=? WHERE id=?', time, id)
        run('UPDATE ledger SET created=? WHERE owner=?', time, id)
        run('UPDATE audit SET created=? WHERE detail=?', time, name)
        return id
      })
    const catalog = models()
    const volumes = [12,16,13,21,23,27,17,22,28,31,26,34,42,32,29,34,37,26,38,42,49,44,36,32,48,41,63,51,74,56]
    let n = 0
    for (const [index, count] of volumes.entries()) {
      const start = today() - (29 - index) * day
      for (let i = 0; i < count; i++) {
        const time = Math.floor(start + (i + 1) * Math.min(day, Date.now() - start) / (count + 1))
        const owner = users[(n * 7 + index) % users.length]
        const m = catalog[+(n % 5 === 1 || n % 7 === 4)]
        const failed = n % 17 === 8
        const kind = ['create','edit','remix','create','edit'][n % 5]
        const id = run(`INSERT INTO jobs(owner,request,fingerprint,kind,model,name,channel,upstream,price,status,reason,created,duration)
          VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`, owner, 'sample-' + n, 'sample', kind, m.id, m.name, m.channel,
          m.upstream, m.price, failed ? 'failed' : 'success', failed ? 'unsupported' : null, time, 320 + n % 33 * 23).lastInsertRowid
        if (!failed) post(owner, -m.price, 'generate', m.name, owner, {job: id, time})
        n++
      }
    }
    return admin
  })
}
module.exports = {seed}
