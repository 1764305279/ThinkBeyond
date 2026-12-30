'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {spawnSync} = require('node:child_process')
const games = require('./sources.cjs')
const {prepare} = require('./sources-build.cjs')

// Run original end-to-end tests against the adapted build in isolation.
// Some suites resolve paths from the current directory, others from __dirname.
async function check(folder) {
  for (const game of games) {
    const [id, , dir] = game
    if (['shrine','src'].includes(dir)) continue
    const cwd = await prepare(game)
    const name = 'ThinkBeyond-'+id+'.html'
    fs.mkdirSync(path.join(cwd,'outputs'),{recursive:true})
    fs.copyFileSync(path.join(folder,name),path.join(cwd,'outputs',name))
    fs.copyFileSync(path.resolve(__dirname,'../browser.cjs'),path.join(cwd,'work/browser.cjs'))
    console.log('Checking',id)
    const result=spawnSync(process.execPath,['--test', 'work/'+dir+'/browser.test.cjs'],{cwd,stdio:'inherit'})
    if (result.status!==0) {
      process.exitCode=1
      console.error('Failed suite',id)
    }
  }
}
check(path.resolve(process.argv[2]||'outputs/ThinkBeyond-Games')).catch(error=>{console.error(error);process.exitCode=1})
