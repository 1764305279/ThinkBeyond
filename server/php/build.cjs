'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { seedData, designOptions } = require('../../work/src/catalog.js')
const root = path.resolve(__dirname, '../..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')
const write = (file, data) => fs.writeFileSync(path.join(root, 'outputs', file), data)
const html = read('outputs/ThinkBeyond.html')
const offline = read('work/src/service.js')
if (!html.includes(offline) || !html.includes('</style>')) throw new Error('请先构建最新的思无界离线版')
const online = html.replace(offline, () => read('server/editor.js'))
  .replace('</style>', () => read('server/editor.css') + '</style>')
  .replace('<html lang="zh-CN">', '<html lang="zh-CN" data-service="yes">')
const seeds = Object.fromEntries(seedData.map(row => {
  const [id, , title, author] = row
  return [id, { id, title, author, allow: row.at(-1), v: 1, line: [] }]
}))
write('ThinkBeyond-Service.html', online)
const {roles,skills,settings,leadSkills} = require('../agent-catalog.cjs')
write('service-catalog.json', JSON.stringify({ seeds, designOptions, agents:{roles,skills,settings,leadSkills} }))
