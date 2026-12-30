'use strict'

const {today, day} = require('./store.cjs')
const {check, integer} = require('./common.cjs')

function overview({one, all}, period) {
  const days = [7,14,30].includes(+period) ? +period : 7
  const start = today() - (days - 1) * day
  const filter = " FROM jobs WHERE created>=? AND kind<>'probe'"
  const totals = one(`SELECT count(*) calls, count(DISTINCT owner) active,
    count(*) FILTER(WHERE status='success') success, count(*) FILTER(WHERE status='failed') failed,
    count(*) FILTER(WHERE status='pending') pending, coalesce(sum(price) FILTER(WHERE status='success'),0) points,
    sum(input) input,sum(output) output, round(avg(duration)) duration` + filter, start)
  const users = one('SELECT count(*) total, count(*) FILTER(WHERE created>=?) fresh FROM accounts', start)
  const series = all(`SELECT (created-?)/? slot, count(*) calls,
    count(*) FILTER(WHERE status='success') success, count(*) FILTER(WHERE status='failed') failed,
    coalesce(sum(price) FILTER(WHERE status='success'),0) points` + filter + ' GROUP BY slot', start, day, start)
  const trend = Array.from({length: days}, (_, slot) => ({date: start + slot * day,
    calls: 0, success: 0, failed: 0, points: 0, ...series.find(item => item.slot === slot)}))
  const ranking = all(`SELECT model, (SELECT name FROM models m WHERE m.id=jobs.model) name, count(*) calls,
    coalesce(sum(price) FILTER(WHERE status='success'),0) points` + filter + ' GROUP BY model ORDER BY calls DESC LIMIT 6', start)
  return {days, totals, users, trend, ranking}
}

const lists = {
  reviews: {
    jobKey: 'a.id',
    fields: `a.id,a.release,a.snapshot,a.status,a.reason,a.created,a.decided,u.name username,u.enabled,
      b.name actor,(SELECT count(*) FROM reports r WHERE r.review=a.id AND r.resolved IS NULL) reports`,
    from: 'reviews a JOIN accounts u ON u.id=a.owner LEFT JOIN accounts b ON b.id=a.actor',
    search: "u.name||' '||json_extract(a.snapshot,'$.title')", filter: 'a.status'
  },
  users: {
    fields: `a.id,a.name,a.role,a.balance,a.enabled,a.created,
      (SELECT count(*) FROM jobs WHERE owner=a.id AND kind<>'probe') calls,
      (SELECT coalesce(sum(price),0) FROM jobs WHERE owner=a.id AND status='pending') held`,
    from: 'accounts a', search: 'a.name', filter: 'a.enabled'
  },
  jobs: {
    jobKey: 'a.id',
    fields: `a.id,a.owner,u.name username,a.kind,a.model,a.name,a.channel,a.upstream,a.price,
      a.status,a.reason,a.created,a.duration,a.input,a.output,a.quote_revision,
      CASE WHEN c.cost_pico IS NULL THEN 'unknown' ELSE 'known' END cost_status,c.cost_pico,c.currency`,
    from: 'jobs a JOIN accounts u ON u.id=a.owner LEFT JOIN calls c ON c.job=a.id AND c.attempt=1', search: "u.name||' '||a.name||' #'||a.id", filter: 'a.status'
  },
  ledger: {
    jobKey: 'a.job',
    fields: 'a.id,a.owner,u.name username,a.kind,a.delta,a.balance,a.note,b.name actor,a.job,a.created',
    from: 'ledger a JOIN accounts u ON u.id=a.owner JOIN accounts b ON b.id=a.actor',
    search: "u.name||' '||a.note||' #'||coalesce(a.job,'')", filter: 'a.kind'
  },
  audit: {
    fields: 'a.id,u.name actor,a.action,a.detail,a.created',
    from: 'audit a JOIN accounts u ON u.id=a.actor', search: "u.name||' '||a.action||' '||a.detail"
  }
}

function list({one, all}, type, params, owner = null) {
  check(Object.hasOwn(lists, type), '没有此列表。', 404)
  const {fields, from, search, filter, jobKey} = lists[type]
  const where = [], args = []
  const add = (clause, value) => { where.push(clause); args.push(value) }
  if (owner) add('a.owner=?', owner)
  const query = (params.get('q') || '').trim()
  // A displayed #number identifies the job itself, even on the ledger.
  if (jobKey && /^#\d+$/.test(query)) add(jobKey + '=?', query.slice(1))
  else if (query) add('instr(lower(' + search + '),lower(?))>0', query.slice(0, 80))
  if (type === 'reviews' && params.get('filter') === 'reported') {
    check(!owner)
    where.push('EXISTS (SELECT 1 FROM reports r WHERE r.review=a.id AND r.resolved IS NULL)')
  } else if (filter && params.get('filter')) add(filter + '=?', params.get('filter'))
  if (params.get('days')) add('a.created>=?', today() - (integer(+params.get('days'), 1, 365) - 1) * day)
  const source = ' FROM ' + from + (where.length ? ' WHERE ' + where.join(' AND ') : '')
  const total = one('SELECT count(*) n' + source, ...args).n
  const size = integer(+(params.get('size') || 12), 1, 100)
  const page = Math.min(Math.max(1, Math.ceil(total / size)), integer(+(params.get('page') || 1), 1, 10000000))
  const rows = all('SELECT ' + fields + source + ' ORDER BY a.id DESC LIMIT ? OFFSET ?',
    ...args, size, (page - 1) * size)
  if (type === 'reviews') for (const row of rows) {
    const snapshot = JSON.parse(row.snapshot)
    delete row.snapshot
    if (owner) {
      delete row.reports
      delete row.username
      delete row.enabled
      row.title = snapshot.title
      row.v = snapshot.v
      if (row.status === 'approved') row.url = '/play/' + snapshot.id
    } else row.snapshot = snapshot
  }
  if (owner) for (const row of rows) {
    delete row.actor
    delete row.upstream
    delete row.channel
    delete row.quote_revision
    delete row.cost_status
    delete row.cost_pico
    delete row.currency
    if (row.kind === 'adjust') row.note = '管理员调整'
  }
  return {rows, total, size, page}
}
module.exports = {overview, list}
