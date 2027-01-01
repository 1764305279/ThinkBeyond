'use strict'

const {createServer} = require('node:http')
const {join} = require('node:path')
const {mkdirSync, readFileSync, mkdtempSync, rmSync} = require('node:fs')
const {check, Problem, integer} = require('./common.cjs')
const {openStore, ttl} = require('./store.cjs')
const {routes, makeAdapter, directory} = require('./providers.cjs')
const {jobService} = require('./jobs.cjs')
const {overview, list, costs, costCsv, riskReport} = require('./reports.cjs')
const risk = require('./risk.cjs')
const {Readable} = require('node:stream')
const {pipeline} = require('node:stream/promises')
const {configure,budgets,reconcile} = require('./budget.cjs')
const {pricing,currentPrice} = require('./pricing.cjs')
const {moderation} = require('./moderation.cjs')
const {serveDownload} = require('./downloads.cjs')
const {listAssets,saveAsset,readAsset} = require('./assets.cjs')

const root = join(__dirname, '..')
const read = file => readFileSync(join(root, file), 'utf8')
const {loadEngine} = require('./library.cjs')

async function bodyOf(req, limit) {
  check(req.headers['content-type']?.split(';')[0] === 'application/json', '需要 JSON 请求。', 415)
  const chunks = []
  let size = 0
  for await (const part of req) {
    size += part.length
    check(size <= limit, '请求过长。', 413)
    chunks.push(part)
  }
  let obj
  try { obj = JSON.parse(Buffer.concat(chunks).toString('utf8')) }
  catch { throw new Problem(400, '请求格式有误。') }
  check(obj && typeof obj === 'object' && !Array.isArray(obj))
  return obj
}

function createApp({file = ':memory:', demo = false, env = {}, send, timeout, publicOrigin = ''} = {}) {
  check(!demo || (file === ':memory:' && !publicOrigin), '演示仅限本机内存环境。')
  check(!publicOrigin || (new URL(publicOrigin).protocol === 'https:' && new URL(publicOrigin).origin === publicOrigin),
    '外部站点必须配置 HTTPS 来源。')
  const html = read('outputs/ThinkBeyond.html')
  const engine = loadEngine(html)
  const offline = read('work/src/service.js')
  check(html.includes(offline), '请重新构建创作台，以匹配离线接口。')
  const online = html.replace(offline, () => read('server/editor.js'))
    .replace('</style>', () => read('server/editor.css') + '</style>')
    .replace('<html lang="zh-CN">', '<html lang="zh-CN" data-service="yes">')
  const channels = routes(env, demo)
  const store = openStore(file, channels, demo)
  const temporary = file === ':memory:'
  const gameRepo = temporary ? mkdtempSync(join(require('node:os').tmpdir(),'tb-games-')) : file+'.games.git'
  const reviews = moderation(store, engine, demo, gameRepo)
  const demoId = demo && require('./demo.cjs').seed(store)
  check(!publicOrigin || !store.needsAdmin(), '请先在本机完成管理员初始化。')
  // Demo administration must never issue requests to paid providers.
  const transport = demo && !send ? async()=>{throw new Problem(409,'演示版不访问外部接口。','unavailable')} : send
  const jobs = jobService(store, channels, engine, makeAdapter(channels, engine, transport, timeout,
    model => store.resolveRoute(model)))
  const cookie = demo ? 'wa_demo' : publicOrigin ? '__Host-weft' : 'wa_local'
  const files = new Map([
    ['/', ['text/html', online]],
    ['/download', ['text/html', read('server/php/download.php')]],
    ['/download/', ['text/html', read('server/php/download.php')]],
    ['/admin', ['text/html', read('server/admin/index.html')]],
    ['/admin/', ['text/html', read('server/admin/index.html')]],
    ['/admin/ThinkBeyond.svg', ['image/svg+xml', read('work/art/ThinkBeyond.svg')]],
    ['/admin/ui.js', ['text/javascript', read('server/admin/ui.js')]],
    ['/admin/ui.css', ['text/css', read('server/admin/ui.css')]]
  ])
  const attempts = new Map()
  let hashing = 0
  async function auth(req, action, body, actor) {
    const key = publicOrigin ? req.headers['x-real-ip'] || req.socket.remoteAddress : req.socket.remoteAddress
    const time = Date.now()
    const recent = (attempts.get(key) || []).filter(t => time - t < 60000)
    check(recent.length < 12 && hashing < 3, '操作频繁，请稍后重试。', 429)
    attempts.set(key, [...recent,time])
    hashing++
    try { return await store.authenticate(action, body, actor) }
    finally { hashing-- }
  }
  function catalog(user) {
    const settings = store.config()
    const {registration,online,gift} = settings
    return {user, ...risk.catalog(store,user,settings), agents: true, compute: true, usagePolicy: true, demo, setup: store.needsAdmin(), registration, online, gift}
  }
  async function dispatch(req, res) {
    const origin = publicOrigin || 'http://127.0.0.1:' + server.address().port
    const url = new URL(req.url, origin)
    const local = !publicOrigin && req.headers.host === 'localhost:' + server.address().port
    const expected = local ? 'http://' + req.headers.host : origin
    check(req.headers.host === new URL(expected).host && url.origin === origin, '请求来源无效。', 403)
    const get = req.method === 'GET'
    const path = url.pathname
    if ((get || req.method === 'HEAD') && path.startsWith('/download/') && path !== '/download/') {
      return serveDownload(res, env.TB_DOWNLOAD_DIR, path.slice(10), !get)
    }
    const play = get && path.match(/^\/play\/(shared-[0-9a-f-]{36})$/)
    const preview = get && path.match(/^\/admin\/preview\/(\d+)$/)
    const raw = (req.headers.cookie || '').split(/;\s*/).find(c => c.startsWith(cookie + '='))?.slice(cookie.length + 1)
    if (get && (files.has(path) || play || preview)) {
      let [type, text] = files.get(path) || ['text/html', preview ? html : online]
      if (play || preview) {
        if (preview) check(store.current(raw)?.role === 'admin', '仅管理员可预览。', 403)
        const snapshot = reviews.snapshotFor(preview ? integer(+preview[1], 1) : play[1], !!preview)
        // Use a replacement callback so dollar sequences in user text stay literal.
        text = text.replace('id="gift">null</script>', () =>
          'id="gift">' + JSON.stringify(snapshot).replace(/</g, '\\u003c') + '</script>')
      }
      res.setHeader('Content-Type', type + '; charset=utf-8')
      res.setHeader('Content-Security-Policy', "default-src 'self'; object-src 'none'; base-uri 'none'; " +
        "frame-ancestors 'none'; form-action 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; " +
        "script-src 'self'" + (path === '/' || play || preview ? " 'unsafe-inline' 'wasm-unsafe-eval'" :
          path.startsWith('/download') ? " 'unsafe-inline'" : ''))
      res.end(text)
      return
    }
    check(path.startsWith('/api/'), '没有此页面。', 404)
    check(get || req.method === 'POST', '不支持的操作。', 405)
    if (!get) check(req.headers.origin === expected, '请从本站提交操作。', 403)
    const agentForm = path === '/api/admin/agents/settings' || path === '/api/admin/agents/role' || path === '/api/admin/agents/lead-skill'
    const user = store.current(raw)
    const assetUpload = path === '/api/admin/assets' && !get
    if (assetUpload) check(user?.role === 'admin','请使用管理员账号。',user ? 403 : 401)
    const body = get ? null : await bodyOf(req, assetUpload ? 17 * 1024 * 1024 : agentForm ? 128 * 1024 : 16384)
    const session = id => {
      store.signOut(raw)
      const value = id ? store.signIn(id) : ''
      res.setHeader('Set-Cookie', cookie + '=' + value + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' +
        (id ? ttl : 0) + (publicOrigin ? '; Secure' : ''))
      return catalog(id ? store.account(id) : null)
    }
    if (get && path === '/api/agent') return store.publicAgent()
    if (get && ['/api/v1/forks','/api/v1/comments'].includes(path))
      return reviews.community.list(url.searchParams,path.endsWith('/comments'),user)
    if (get && path === '/api/catalog') return catalog(user)
    if (get && path === '/api/v1/catalog') return reviews.gameCatalog(url.searchParams)
    if (!get && path === '/api/logout') return session(null)
    if (!get && demo && path === '/api/demo') return session(demoId)
    if (!get && ['/api/setup','/api/login','/api/register'].includes(path)) {
      const action = path.slice(5)
      if (action === 'setup') check(!publicOrigin && store.needsAdmin(), '无需初始化。', 403)
      return session(await auth(req, action, body))
    }
    check(user, '请先登录账号。', 401, 'login')
    const actor = user.id
    if (!get && path === '/api/v1/comments') return reviews.community.comment(user,body)
    if (get && path === '/api/reviews') return list(store, 'reviews', url.searchParams, actor)
    if (!get && path === '/api/reviews') return reviews.creator(user, 'submit', body)
    if (!get && path === '/api/reviews/withdraw') return reviews.creator(user, 'withdraw', body)
    if (!get && path === '/api/reviews/report') return reviews.creator(user, 'report', body)
    if (!get && path === '/api/generate') {
      check(body.owner === actor, '登录账号已变化，请刷新后操作。', 409, 'account')
      // Count submissions independently of the paid job quota, including refusals.
      const key = 'generate:' + actor
      const now = Date.now()
      const recent = (attempts.get(key) || []).filter(t=>now-t<60000)
      check(recent.length < 60, '提交过于频繁，请稍后重试。', 429, 'limited')
      attempts.set(key, [...recent,now])
      return jobs.execute(actor, body)
    }
    if (get && path === '/api/history') return list(store, 'jobs', url.searchParams, actor)
    if (get && path === '/api/ledger') return list(store, 'ledger', url.searchParams, actor)
    if (get && path === '/api/progress') return jobs.progress(actor, url.searchParams.get('request'))
    if (get && path === '/api/result') return jobs.receipt(actor, integer(+url.searchParams.get('id'), 1))
    check(path.startsWith('/api/admin/'), '没有此操作。', 404)
    check(user.role === 'admin', '仅管理员可操作。', 403)
    const page = path.slice('/api/admin/'.length)
    if (get) {
      if (page === 'reports') return reviews.reports(integer(+url.searchParams.get('id'), 1),
        integer(+(url.searchParams.get('page') || 1), 1))
      if (page === 'overview') return overview(store, url.searchParams.get('days'))
      if (page === 'costs') return costs(store,url.searchParams)
      if (page === 'costs.csv') {
        const lines = costCsv(store,url.searchParams)
        const head = lines.next().value
        res.setHeader('Content-Type','text/csv; charset=utf-8')
        res.setHeader('Content-Disposition','attachment; filename="ThinkBeyond-Costs.csv"')
        res.write(head)
        await pipeline(Readable.from(lines),res)
        return
      }
      if (page === 'agents/context') return store.agentContext(url.searchParams.get('id'))
      if (page === 'assets' || page === 'agents/assets') return listAssets(store,url.searchParams,page==='agents/assets')
      if (page === 'assets/item') return store.transaction(()=>readAsset(store,url.searchParams))
      if (page === 'agents') return store.agentConfig()
      if (page === 'compute') return store.computeConfig()
      if (page === 'budgets') return {policies:budgets(store),channels:Object.keys(channels)}
      if (page === 'risk') return riskReport(store,url.searchParams)
      if (page === 'settings') return store.config()
      if (page === 'models') return {
        models: store.models().map(m=>({...m,purchase:currentPrice(store,m)})),
        channels: store.channelList()
      }
      return list(store, page, url.searchParams)
    }
    if (page === 'directory') return directory(channels, body.channel, send, timeout)
    if (page === 'probe') return jobs.execute(actor, body, true)
    if (page === 'create-user') {
      await auth(req, 'create', body, actor)
      return {ok: true}
    }
    return store.transaction(() => {
      switch (page) {
        case 'reviews': return reviews.decide(actor, body)
        case 'risk': return risk.configure(store,body,actor)
        case 'risk-account': return risk.review(store,body,actor)
        case 'budgets': return configure(store,body,actor,channels)
        case 'reconcile': return reconcile(store,body,actor)
        case 'preview-price': return pricing(store,body)
        case 'purchase': return pricing(store,body,actor)
        case 'preview-import': return store.importModels(body)
        case 'import': return store.importModels(body, actor)
        case 'channels': store.setChannel(body, actor); break
        case 'models': store.saveModel(body, actor); break
        case 'agents/team': store.saveTeam(actor, body); break
        case 'assets': return saveAsset(store,actor,body)
        case 'agents/settings': store.saveAgentSettings(actor, body); break
        case 'agents/lead-skill': store.saveLeadSkill(actor, body); break
        case 'agents/role': store.saveAgentRole(actor, body); break
        case 'agents/role-status': store.changeAgentRoleStatus(actor, body); break
        case 'agents/skill-status': store.changeAgentSkillStatus(actor, body); break
        case 'compute/account': store.saveAccount(actor, body); break
        case 'compute/pricing': store.savePricing(actor, body); break
        case 'compute/group': store.saveGroup(actor, body); break
        case 'settings': store.updateSettings(actor, body); break
        case 'adjust': store.adjust(actor, body); break
        case 'status': store.changeUser(actor, body); break
        default: throw new Problem(404, '没有此操作。')
      }
      return {ok: true}
    })
  }

  const server = createServer({requestTimeout: 15000, headersTimeout: 10000}, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    try {
      const result = await dispatch(req, res)
      if (!res.writableEnded) res.end(JSON.stringify(result))
    } catch (err) {
      if (res.headersSent) return res.destroy()
      const safe = err instanceof Problem ? err : new Problem(500, '服务暂不可用。', 'internal')
      res.statusCode = safe.status
      res.end(JSON.stringify({error: safe.message, code: safe.code}))
    }
  })
  const cleanup = setInterval(() => {
    store.maintenance()
    for (const [key, times] of attempts) if (times.at(-1) < Date.now() - 60000) attempts.delete(key)
  }, 15000).unref()
  server.on('close', () => { clearInterval(cleanup); store.db.close() })
  if (temporary) server.on('close',()=>rmSync(gameRepo,{recursive:true,force:true}))
  return {server, store, gameRepo}
}

if (require.main === module) {
  const demo = process.argv.includes('--demo')
  const dir = join(root, 'var')
  try {
    if (!demo) mkdirSync(dir, {recursive: true, mode: 0o700})
    const {server} = createApp(demo ? {demo} :
      {file: join(dir, 'weft.sqlite'), env: process.env, publicOrigin: process.env.WEFT_ORIGIN})
    const port = integer(Number(process.env.WEFT_PORT || (demo ? 4174 : 4173)), 1, 65535)
    server.on('error', () => { console.error('监听失败，请检查端口是否占用。'); process.exitCode = 1 })
    server.listen(port, '127.0.0.1', () => console.log(
      (demo ? '本机模拟 · 重启重置' : 'ThinkBeyond') + ' http://127.0.0.1:' + port + '  后台 /admin'))
  } catch (e) {
    console.error(e instanceof Problem ? e.message : '启动失败，请检查构建产物、数据库及渠道配置。')
    process.exitCode = 1
  }
}
module.exports = {createApp}
