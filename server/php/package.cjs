'use strict'
const {execFileSync} = require('node:child_process')
const {createHash} = require('node:crypto')
const {readFileSync,writeFileSync,existsSync} = require('node:fs')
const {resolve} = require('node:path')
const Zip = require('jszip')
const root = resolve(__dirname,'../..')
const file = name => readFileSync(resolve(root,name))
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const sources = [
  'server/admin/index.html','server/admin/ui.js','server/admin/ui.css','work/art/ThinkBeyond.svg',
  'outputs/ThinkBeyond.html','outputs/ThinkBeyond-Service.html','outputs/service-catalog.json',
  ...['core.php','agents.php','compute.php','teams.php','budget.php','risk.php','assets.php','accounts.php','mail.php','models.php','reviews.php','community.php','reports.php','jobs.php','schema.sql',
    'install.php','installer.php','setup.php','setup-page.php','public/index.php','updates.php','github.php',
    'scheduled.php','downloads.php','download.php'].map(name=>'server/php/'+name)
]
function version() {
  if (!existsSync(resolve(root,'.git'))) return JSON.parse(file('work/version.json'))
  const git = (...args) => execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim()
  if (git('rev-parse','--is-shallow-repository') !== 'false') throw Error('需要完整的提交历史')
  return {sha:git('rev-parse','HEAD'),revision:Number(git('rev-list','--count','HEAD'))}
}
async function bundle({sha,revision}, universal=false) {
  if (!/^[a-f0-9]{40}$/.test(sha) || !Number.isSafeInteger(revision) || revision<1) throw Error('无效的版本信息')
  if (!['linux','win32'].includes(process.platform) || process.arch!=='x64') throw Error('需要 Linux 或 Windows x64')
  const zip = new Zip()
  function add(name,content,mode=0o644) {
    if (!content.length) throw Error('空文件 '+name)
    zip.file(name,content,{createFolders:false,unixPermissions:mode})
  }
  add('README.md',file('server/php/README.md'))
  add('bootstrap.php',file('server/php/bootstrap.php'))
  add('update.php',"<?php\nrequire __DIR__.'/bootstrap.php';\nrequire TB_APP.'/server/php/scheduled.php';\n")
  add('install.php',"<?php\nrequire __DIR__.'/bootstrap.php';\nrequire TB_APP.'/server/php/install.php';\n")
  add('public/index.php',"<?php\nrequire dirname(__DIR__).'/bootstrap.php';\nrequire TB_APP.'/server/php/public/index.php';\n")
  const files = {}
  for (const name of sources) {
    const content = file(name)
    add('app/'+name,content)
    files[name] = hash(content)
  }
  for (const platform of universal ? ['linux','win32'] : [process.platform]) {
    const name = 'thinkbeyond-rules'+(platform==='win32'?'.exe':'')
    const content = file((platform===process.platform?'target/release/':'outputs/native/')+name)
    if (platform==='win32' ? content.toString('ascii',0,2)!=='MZ' : content.readUInt32BE(0)!==0x7f454c46) {
      throw Error('规则程序平台不匹配')
    }
    add('app/target/release/'+name,content,0o755)
    files['target/release/'+name]=hash(content)
  }
  add('app/manifest.json',JSON.stringify({format:1,sha,revision,files}))
  return zip.generateAsync({type:'nodebuffer',platform:'UNIX',compression:'DEFLATE'})
}
if (require.main===module) bundle(version(),process.argv.includes('--universal')).then(bytes=>{
  writeFileSync(resolve(root,'outputs/ThinkBeyond-Admin.zip'),bytes)
  console.log('ThinkBeyond-Admin.zip',bytes.length,hash(bytes))
})
module.exports = {bundle,sources,version}
