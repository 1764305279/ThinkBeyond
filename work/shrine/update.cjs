'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {board, modes, dates} = require('./standings.js')
const source = 'https://epoch.ai/data/eci_scores.csv'

// Quoted organization lists can contain commas, escaped quotes and line breaks.
function csv(text) {
  const rows = []
  let fields = [], field = '', quoted = false
  for (let i = 0; i <= text.length; i++) {
    const c = text[i] ?? '\n'
    if (c === '"') {
      if (quoted && text[i + 1] === '"') { field += '"'; i++ }
      else if (quoted || !field) quoted = !quoted
      else throw Error('CSV 引号位置错误')
    } else if (!quoted && (c === ',' || c === '\n')) {
      fields.push(field.trim())
      field = ''
      if (c === '\n') {
        if (fields.some(Boolean)) rows.push(fields)
        fields = []
      }
    } else if (c !== '\r') field += c
  }
  if (quoted) throw Error('CSV 引号未闭合')
  return rows
}

function snapshot(text, asOf) {
  const [headers, ...rows] = csv(text)
  const keys = ['Model', 'Organization', 'Country (of organization)', 'date', 'eci', 'Model accessibility']
  const cols = keys.map(key => headers?.indexOf(key) ?? -1)
  if (cols.includes(-1) || rows.length < 100) throw Error('ECI 字段缺失或数据不完整')
  const names = new Set(), models = []
  for (const row of rows) {
    if (row.length !== headers.length) throw Error('ECI 列数异常')
    const [name, org, country, date, eci, access] = cols.map(i => row[i])
    if (!name || names.has(name) || name.length > 100 || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        new Date(date).toISOString().slice(0, 10) !== date || !/^\d+(\.\d+)?$/.test(eci) ||
        !Number.isFinite(Number(eci))) throw Error('ECI 模型重复、分数或日期异常')
    names.add(name)
    if (org && country) models.push({name, org, country, date, score: Number(eci), access})
  }
  // Only ship records that can actually appear on the stage.
  const visible = new Set()
  for (const date of dates(asOf)) {
    for (const mode of Object.keys(modes)) {
      const top = board(models, mode, date)
      if (top.length !== 5) throw Error('ECI 缺少五个有效代表，请核对原始数据')
      top.forEach(m => visible.add(m.name))
    }
  }
  return {source, asOf, models: models.filter(m => visible.has(m.name))}
}

async function update() {
  const res = await fetch(source, {redirect: 'error', signal: AbortSignal.timeout(30000)})
  if (!res.ok) throw Error('ECI 下载失败 ' + res.status)
  const data = snapshot(await res.text(), new Date().toISOString().slice(0, 10))
  const file = path.join(__dirname, 'eci.json')
  if (fs.existsSync(file)) {
    const old = JSON.parse(fs.readFileSync(file, 'utf8'))
    const newest = x => x.models.map(m => m.date).sort().at(-1)
    if (old.asOf > data.asOf || newest(old) > newest(data)) throw Error('来源日期倒退，请核对')
  }
  const tmp = file + '.' + process.pid + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', {flag: 'wx'})
  fs.renameSync(tmp, file)
  console.log('Epoch AI · ECI', data.asOf, data.models.length, '款入榜模型')
}

if (require.main === module) update().catch(e => {
  console.error('保留旧榜单。', e.message)
  process.exitCode = 1
})
module.exports = {snapshot, csv}
