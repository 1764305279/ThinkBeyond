'use strict'
const {createServer} = require('node:http')
const {randomUUID} = require('node:crypto')
const {DatabaseSync} = require('node:sqlite')
const {build} = require('./build.cjs')
const {models} = require('./eci.json')

function room(file = ':memory:') {
  const db = new DatabaseSync(file)
  db.exec('CREATE TABLE IF NOT EXISTS faith (player TEXT PRIMARY KEY, model TEXT NOT NULL)')
  const set = db.prepare('INSERT INTO faith VALUES (?, ?) ON CONFLICT(player) DO UPDATE SET model = excluded.model')
  const remove = db.prepare('DELETE FROM faith WHERE player = ?')
  const own = db.prepare('SELECT model FROM faith WHERE player = ?')
  const tally = db.prepare('SELECT model, COUNT(*) AS n FROM faith GROUP BY model')
  const names = new Set(models.map(m => m.name))
  const html = build(true)
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('X-Frame-Options','DENY')
    const player = /(?:^|; *)shrine_player=([a-f0-9-]{36})(?:;|$)/.exec(req.headers.cookie || '')?.[1]
    function reply(status, body = '') {
      res.writeHead(status)
      res.end(body)
    }
    if (req.url === '/' && req.method === 'GET') {
      if (!player) res.setHeader('Set-Cookie', 'shrine_player='+randomUUID()+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000')
      res.setHeader('Content-Type','text/html; charset=utf-8')
      return reply(200,html)
    }
    if (req.url !== '/faith') return reply(404)
    if (!player) return reply(403)
    try {
      if (req.method === 'PUT') {
        if (req.headers.origin !== 'http://'+req.headers.host ||
            req.headers['content-type'] !== 'application/json') return reply(403)
        const chunks = []
        let size = 0
        for await (const chunk of req) {
          size += chunk.length
          if (size > 1024) return reply(413)
          chunks.push(chunk)
        }
        const name = JSON.parse(Buffer.concat(chunks).toString()).model
        if (name === null) remove.run(player)
        else if (names.has(name)) set.run(player,name)
        else return reply(400)
      } else if (req.method !== 'GET') return reply(405)
      const mine = own.get(player)?.model ?? null
      const counts = Object.fromEntries(tally.all().filter(r => names.has(r.model)).map(r => [r.model,r.n]))
      res.setHeader('Content-Type','application/json')
      reply(200,JSON.stringify({mine,counts}))
    } catch (error) {
      reply(error instanceof SyntaxError || error instanceof TypeError ? 400 : 500)
    }
  })
  server.on('close', () => db.close())
  return server
}
if (require.main === module) {
  const lan = process.argv.includes('--lan')
  const server = room(require('node:path').resolve(__dirname,'../../shrine.sqlite'))
  server.listen(4178,lan ? '0.0.0.0' : '127.0.0.1',() => {
    console.log('众智神殿 · http://127.0.0.1:4178/ · Ctrl+C 关闭')
    if (lan) console.log('同一局域网的玩家请用房主电脑的局域网地址访问端口 4178。')
  })
}
module.exports = room
