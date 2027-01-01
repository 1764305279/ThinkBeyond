'use strict'

const {randomUUID, createHash} = require('node:crypto')
const {check, string, integer, flag} = require('./common.cjs')
const {designOptions} = require('../work/src/catalog.js')

const {editions} = require('./library.cjs')
const publicId = /^shared-[0-9a-f-]{36}$/
function fields(value, allowed) {
  check(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).every(key => allowed.includes(key)), '请只提交发布版本的公开内容。')
}
function design(ui) {
  if (ui === undefined) return undefined
  fields(ui, Object.keys(designOptions))
  const result = {}
  for (const [key, choices] of Object.entries(designOptions)) {
    check(typeof ui[key] === 'string' && Object.hasOwn(choices, ui[key]), '界面设计无效。')
    result[key] = ui[key]
  }
  return result
}

function moderation(store, engine, demo, gameRepo) {
  const {one, all, run, audit, transaction} = store
  // SQLite's built-in lower() only folds ASCII. Match the MySQL catalog for accented names too.
  store.db.function('catalog_lower', {deterministic:true}, value => value?.toLowerCase() ?? '')
  const seeds = Object.values(editions(engine))
  const published = id => one(`SELECT r.id,r.snapshot FROM reviews r JOIN accounts u ON u.id=r.owner
    WHERE r.public_id=? AND r.status='approved' AND u.enabled=1`, id)
  function snapshotFor(id, preview = false) {
    const row = preview ? one('SELECT snapshot FROM reviews WHERE id=?', id) : published(id)
    check(row, '该版本暂不可用。', 404)
    const game = JSON.parse(row.snapshot)
    delete game.listed
    return game
  }
  const community = require('./community.cjs').community(store,gameRepo,seeds,snapshotFor)
  function gameCatalog(params) {
    const size = params.get('limit') ?? '12'
    check(/^\d+$/.test(size), '分页大小无效。')
    const limit = integer(Number(size), 1, 50)
    let after = ''
    const args = []
    if (params.has('cursor')) {
      const cursor = /^(\d{1,15})\.(shared-[a-f0-9-]{36})$/.exec(params.get('cursor'))
      check(cursor, '分页位置无效。')
      after = ' AND (r.decided < ? OR (r.decided = ? AND r.public_id < ?))'
      args.push(Number(cursor[1]), Number(cursor[1]), cursor[2])
    }
    const work = params.get('workId')
    const view = params.get('view')
    check(view === null || (view === 'works' && work === null), '目录视图无效。')
    check(work === null || /^work-[0-9a-f-]{36}$/.test(work), '作品编号无效。')
    const grouped = view === 'works' || work !== null
    const workId = "COALESCE(w.work_id,replace(r.public_id,'shared-','work-'))"
    const siblings = " FROM work_versions v JOIN reviews s ON s.id=v.review WHERE v.work_id=w.work_id" +
      " AND s.owner=r.owner AND s.status='approved' AND s.decided IS NOT NULL AND json_type(s.snapshot,'$.listed')='true'"
    const extra = grouped ? ', '+workId+' AS work_id, CASE WHEN w.review IS NULL THEN 1 ELSE (SELECT COUNT(*)'+siblings+') END AS versions' : ''
    // Rank against the entire visible work, independent of text filters and the page cursor.
    if (view) after += ' AND NOT EXISTS (SELECT 1'+siblings+
      ' AND (v.edition>w.edition OR (v.edition=w.edition AND v.review>w.review)))'
    if (work) {
      after += ' AND '+workId+'=?'
      args.push(work)
    }
    const q = (params.get('q') || '').trim()
    check([...q].length <= 64 && !/[\u0000-\u001f]/.test(q), '搜索内容无效。')
    if (q) {
      after += ' AND ('+['title','intro','author'].map(field =>
        "instr(catalog_lower(json_extract(r.snapshot,'$."+field+"')),?)>0").join(' OR ')+')'
      const needle = q.toLowerCase()
      args.push(needle,needle,needle)
    }
    if (params.has('mode')) {
      const mode = params.get('mode')
      check(/^[a-z][a-z0-9_-]{0,31}$/.test(mode),'玩法无效。')
      after += " AND json_extract(r.snapshot,'$.cfg.mode')=?"
      args.push(mode)
    }
    if (params.has('remix')) {
      const remix = params.get('remix')
      check(['0','1'].includes(remix),'二创筛选无效。')
      after += " AND json_extract(r.snapshot,'$.allow')=?"
      args.push(Number(remix))
    }
    const rows = all("SELECT r.public_id,r.decided,r.snapshot"+extra+" FROM reviews r JOIN accounts u ON u.id=r.owner " +
      (grouped ? 'LEFT JOIN work_versions w ON w.review=r.id ' : '') +
      "WHERE r.status='approved' AND u.enabled=1 AND r.decided IS NOT NULL " +
      "AND json_type(r.snapshot,'$.listed')='true'" + after +
      ' ORDER BY r.decided DESC, r.public_id DESC LIMIT ?', ...args, limit+1)
    const items = rows.slice(0,limit).map(row => {
      const {title,author,intro,v,cfg,allow} = JSON.parse(row.snapshot)
      return {releaseId:row.public_id,title,author,intro,v,mode:cfg.mode,allow:!!allow,
        ...(grouped ? {workId:row.work_id,versionCount:row.versions} : {})}
    })
    const last = rows[limit-1]
    return {items,nextCursor:rows.length > limit ? last.decided+'.'+last.public_id : null}
  }
  // Only an approved share, a creator's own approved local release or a built-in
  // example can supply attribution. Never accept a byline chain from the browser.
  function sourceFor(id, owner) {
    const seed = seeds.find(s => s.id === id)
    const row = seed ? null : publicId.test(id) ? published(id) :
      one("SELECT snapshot FROM reviews WHERE owner=? AND release=? AND status='approved'", owner, id)
    const source = seed || (row && JSON.parse(row.snapshot))
    check(source?.allow, '来源尚未通过审核、已不可用或未授权二创。请先核对原版。', 409)
    return source
  }
  function lineage(source, owner) {
    if (source == null) return []
    const {id, title, v, author, line} = sourceFor(string(source, 80), owner)
    check(line.length < 32, '二创来源层级过多。')
    return [...line, {id,title,v,author}]
  }
  function submit(user, body) {
    check(demo || user.role === 'user', '请用独立的创作者账号送审。', 403)
    fields(body, ['owner','release'])
    const r = body.release
    fields(r, ['id','v','title','intro','author','allow','cfg','ui','source','listed','workKey'])
    const key = string(r.id, 80)
    check(/^[a-zA-Z0-9_-]{6,80}$/.test(key) && !key.startsWith('shared-'), '发布编号无效。')
    const owner = user.id
    // A project hint never authorizes a read. Bind it to this account and the direct source.
    const grouped = Object.hasOwn(r,'workKey')
    if (grouped) check(r.listed === true && typeof r.workKey === 'string' && /^[a-zA-Z0-9_-]{6,80}$/.test(r.workKey), '作品编号无效。')
    const existing = one('SELECT id,public_id,snapshot,status FROM reviews WHERE owner=? AND release=?', owner, key)
    const id = existing?.public_id || 'shared-' + randomUUID()
    check(r.cfg && typeof r.cfg === 'object' && !Array.isArray(r.cfg), '缺少游戏规则。')
    if (r.cfg.mode === 'scene') check(Array.isArray(r.cfg.entities) && !r.cfg.entities.some(Array.isArray))
    const problem = engine.validate(r.cfg)
    check(problem === '', '游戏规则无效，请修改并重新试玩。')
    const snapshot = JSON.stringify({
      id, pid:id, v:integer(r.v, 1), title:string(r.title, 24), intro:string(r.intro, 160),
      author:string(r.author, 24), avatar:0, allow:!!flag(r.allow), cfg:r.cfg, ui:design(r.ui),
      line:lineage(r.source, owner), plays:0, forks:0,
      listed:Object.hasOwn(r, 'listed') && flag(r.listed) ? true : undefined
    })
    const parent = JSON.parse(snapshot).line.at(-1)
    const group = grouped ? createHash('sha256').update([owner,r.workKey,parent?.id || ''].join('\0')).digest('hex') : null
    if (existing) {
      const saved = one('SELECT group_key FROM work_versions WHERE review=?',existing.id)
      check(!saved || saved.group_key === group, '已送审版本不能更换所属作品。',409)
      check(snapshot === existing.snapshot, '该版本已送审，修改后请发布新版本。', 409)
      return {id:existing.id, status:existing.status}
    }
    const review = run('INSERT INTO reviews(owner,release,public_id,snapshot,created) VALUES(?,?,?,?,?)',
      owner, key, id, snapshot, Date.now()).lastInsertRowid
    if (group) {
      const work = one('SELECT work_id FROM work_versions WHERE group_key=? LIMIT 1',group)
      run('INSERT INTO work_versions(review,work_id,group_key,edition) VALUES(?,?,?,?)',
        review,work?.work_id || 'work-'+randomUUID(),group,r.v)
    }
    if (parent) run('INSERT INTO game_forks(review,parent_id) VALUES(?,?)',review,parent.id)
    audit(owner, '提交审核', '#' + review)
    return {id:review, status:'pending'}
  }
  function transition(actor, id, before, after, reason, label) {
    const result = run('UPDATE reviews SET status=?,actor=?,reason=?,decided=? WHERE id=? AND status=?',
      after, actor, reason, Date.now(), id, before)
    check(result.changes === 1, '审核状态已更新，请刷新后再操作。', 409)
    if (before === 'approved') run('UPDATE reports SET resolved=? WHERE review=? AND resolved IS NULL', actor, id)
    audit(actor, label, '#' + id + (reason ? ' · ' + reason : ''))
    return {id, status:after}
  }
  function creator(user, action, body) {
    check(body.owner === user.id, '登录账号已变化，请刷新后操作。', 409)
    return transaction(() => {
      if (action === 'submit') return submit(user, body)
      if (action === 'report') {
        const row = published(string(body.id, 80))
        check(row, '该版本暂不可用。', 404)
        const reason = string(body.reason, 240, 2)
        const result = run(`INSERT INTO reports(review,reporter,reason,created) VALUES(?,?,?,?)
          ON CONFLICT(review,reporter) DO NOTHING`, row.id, user.id, reason, Date.now())
        if (result.changes) audit(user.id, '举报作品', '#' + row.id)
        return {ok:true, duplicate:!result.changes}
      }
      const id = integer(body.id, 1)
      check(one('SELECT 1 FROM reviews WHERE id=? AND owner=?', id, user.id), '找不到该版本。', 404)
      check(['pending','approved'].includes(body.status))
      return transition(user.id, id, body.status, 'withdrawn', '', '作者撤回')
    })
  }
  function reports(id, page) {
    const size = 5
    const rows = all(`SELECT id,created,reason FROM reports WHERE review=? AND resolved IS NULL
      ORDER BY id LIMIT ? OFFSET ?`, id, size + 1, (page - 1) * size)
    return {rows:rows.slice(0,size), more:rows.length > size}
  }
  function decide(actor, body) {
    const id = integer(body.id, 1)
    const row = one('SELECT owner,snapshot FROM reviews WHERE id=?', id)
    check(row, '找不到该版本。', 404)
    check(demo || actor !== row.owner, '不能审核自己的作品。', 403)
    if (body.action === 'dismiss') {
      const report = integer(body.report, 1)
      const result = run('UPDATE reports SET resolved=? WHERE id=? AND review=? AND resolved IS NULL', actor, report, id)
      check(result.changes === 1, '举报已处理，请刷新。', 409)
      audit(actor, '驳回举报', '#' + id + ' · 举报 #' + report)
      return {ok:true}
    }
    if (body.action === 'approve') {
      const snap = JSON.parse(row.snapshot)
      check(store.account(row.owner)?.enabled, '作者账号已停用。', 409)
      check(engine.validate(snap.cfg) === '', '此版本的游戏规则已失效。', 409)
      for (const source of snap.line) sourceFor(source.id, row.owner)
      community.record(snap)
      return transition(actor, id, 'pending', 'approved', '', '审核通过')
    }
    check(['reject','remove'].includes(body.action), '审核操作无效。')
    const reason = string(body.reason, 240, 2)
    return body.action === 'reject' ? transition(actor, id, 'pending', 'rejected', reason, '审核退回') :
      transition(actor, id, 'approved', 'removed', reason, '作品下架')
  }
  return {creator, decide, reports, snapshotFor, gameCatalog, community}
}

module.exports = {moderation}
