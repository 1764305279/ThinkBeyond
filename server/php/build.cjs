'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { designOptions } = require('../../work/src/catalog.js')
const root = path.resolve(__dirname, '../..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')
const write = (file, data) => fs.writeFileSync(path.join(root, 'outputs', file), data)
const html = read('outputs/ThinkBeyond.html')
const online = require('./editor-page.cjs')(html, read)
const {editions,loadEngine} = require('../library.cjs')
const seeds = editions(loadEngine(html))
write('ThinkBeyond-Service.html', online)
// The existing server-only catalog is included in upgrade manifests. Never embed this in the player.
const { roles, settings, leadSkills, skills } = require('../agent-catalog.cjs')
const sources = skills.map(({id,role,name,kind,repo,path,commit,license,description}) => ({
  id,role_id:role,name,kind,repo,source_path:path,license,pinned_commit:commit,description,
  source_url:'https://github.com/'+repo+'/'+(path.endsWith('/')?'tree':'blob')+'/'+commit+'/'+path
})).sort((a,b)=>a.role_id.localeCompare(b.role_id)||a.id.localeCompare(b.id))
write('service-catalog.json', JSON.stringify({ seeds, designOptions, agents:{roles,settings,leadSkills,skills:sources} }))
