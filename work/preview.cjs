'use strict'
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const {execFileSync} = require('node:child_process')
const {describe,snapshot} = require('./version.cjs')

function config(base,build) {
  if(!/^\d+\.\d+\.0$/.test(base)||!/^[1-9]\d*$/.test(build)||Number(build)>65535) throw Error('Invalid Windows build number')
  return {productName:'ThinkBeyond Preview',identifier:'com.thinkbeyond.preview',
    mainBinaryName:'ThinkBeyondPreview',version:base.replace(/\.0$/,'.'+build),
    app:{windows:[{...require('../desktop/src-tauri/tauri.conf.json').app.windows[0],title:'思无界 · 团队体验版'}]}}
}
function bundle() {
  const info=describe()
  if (info.channel!=='develop'||info.dirty) throw Error('A clean develop checkout is required')
  const conf=config(require('../desktop/src-tauri/tauri.conf.json').version,process.env.GITHUB_RUN_NUMBER)
  const assets='outputs/preview'
  const override=path.resolve('outputs/preview.config.json')
  fs.mkdirSync('outputs',{recursive:true})
  fs.writeFileSync(override,JSON.stringify(conf))
  execFileSync(process.execPath,['work/desktop.cjs'],{stdio:'inherit'})
  const html=fs.readFileSync('outputs/ThinkBeyond.html')
  if(!html.equals(fs.readFileSync('desktop/src-tauri/dist/index.html'))||
    JSON.stringify(snapshot(html))!==JSON.stringify(info)) throw Error('Desktop / HTML identity mismatch')
  const cli=require.resolve('@tauri-apps/cli/tauri.js')
  execFileSync(process.execPath,[cli,'build','--config','desktop/src-tauri/tauri.conf.json','--config',override],{
    stdio:'inherit',env:{...process.env,THINKBEYOND_PREVIEW_SHA:info.sha,THINKBEYOND_RELEASE_SHA:''}
  })
  fs.mkdirSync(assets,{recursive:true})
  const files=['ThinkBeyond.html','version.json']
  for (const {name} of require('./standalone.cjs')) {
    fs.copyFileSync(path.join('outputs',name),path.join(assets,name))
    files.push(name)
  }
  fs.writeFileSync(path.join(assets,files[0]),html)
  fs.writeFileSync(path.join(assets,files[1]),JSON.stringify({...info,version:conf.version},null,2)+'\n')
  for(const [kind,ext] of [['nsis','.exe'],['msi','.msi']]){
    const dir='target/release/bundle/'+kind
    const matches=fs.readdirSync(dir).filter(name=>name.endsWith(ext)&&name.includes(conf.version)&&name.includes('Preview'))
    if(matches.length!==1)throw Error('Expected one matching preview installer for '+kind)
    const dest='ThinkBeyond-Preview'+ext
    fs.copyFileSync(path.join(dir,matches[0]),path.join(assets,dest))
    files.push(dest)
  }
  const sums=files.map(name=>crypto.createHash('sha256').update(fs.readFileSync(path.join(assets,name))).digest('hex')+'  '+name)
  fs.writeFileSync(path.join(assets,'SHA256SUMS.txt'),sums.join('\n')+'\n')
  console.log('ThinkBeyond Preview · r'+info.revision+' · '+info.sha+' · '+conf.version)
}
if(require.main===module)bundle()
module.exports={config}
