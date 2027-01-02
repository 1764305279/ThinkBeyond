'use strict'
const {execFileSync} = require('node:child_process')
const {createHash} = require('node:crypto')
const {readFileSync,writeFileSync,existsSync} = require('node:fs')
const {resolve} = require('node:path')
if (require.main===module) require('../../work/local-only.cjs')(process.env)
const {checkDownload,checkEntry} = require('./package-limits.cjs')
const {ZipFile} = require('yazl')
const {buffer} = require('node:stream/consumers')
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
// A release can inspect the other platform's program, but cannot run it.
// Check that the entry point belongs to executable bytes present in the file.
function linuxX64(bytes) {
  if (bytes.length<64 || bytes.readUInt32BE(0)!==0x7f454c46 || bytes[4]!==2 || bytes[5]!==1 ||
      bytes[6]!==1 || ![2,3].includes(bytes.readUInt16LE(16)) || bytes.readUInt16LE(18)!==62 ||
      bytes.readUInt16LE(52)!==64 || bytes.readUInt16LE(54)!==56) return false
  const entry = bytes.readBigUInt64LE(24)
  const start = Number(bytes.readBigUInt64LE(32))
  const end = start + bytes.readUInt16LE(56)*56
  if (!entry || start<64 || end>bytes.length) return false
  let executable = false
  for (let at=start; at<end; at+=56) {
    const size = bytes.readBigUInt64LE(at+32)
    if (size && bytes.readBigUInt64LE(at+8)+size>bytes.length) return false
    const address = bytes.readBigUInt64LE(at+16)
    if (bytes.readUInt32LE(at)===1 && (bytes.readUInt32LE(at+4)&1) &&
        entry>=address && entry<address+size) executable = true
  }
  return executable
}
function windowsX64(bytes) {
  if (bytes.length<64 || bytes.readUInt16LE(0)!==0x5a4d) return false
  const pe = bytes.readUInt32LE(60)
  if (pe<64 || pe+24>bytes.length || bytes.readUInt32LE(pe)!==0x4550 ||
      bytes.readUInt16LE(pe+4)!==0x8664 || (bytes.readUInt16LE(pe+22)&0x2002)!==2) return false
  const optionalSize = bytes.readUInt16LE(pe+20)
  const start = pe+24+optionalSize
  const end = start+bytes.readUInt16LE(pe+6)*40
  if (optionalSize<112 || end>bytes.length || bytes.readUInt16LE(pe+24)!==0x20b) return false
  const entry = bytes.readUInt32LE(pe+40)
  let executable = false
  for (let at=start; at<end; at+=40) {
    const size = bytes.readUInt32LE(at+16)
    const offset = bytes.readUInt32LE(at+20)
    if (size && (offset<end || offset+size>bytes.length)) return false
    const address = bytes.readUInt32LE(at+12)
    if (entry && (bytes.readUInt32LE(at+36)&0x20000000) &&
        entry>=address && entry<address+size) executable = true
  }
  return executable
}
const rulesName = platform => 'thinkbeyond-rules'+(platform==='win32'?'.exe':'')
function universalRequested(args,exists=existsSync) {
  const other = process.platform==='win32'?'linux':'win32'
  return args.includes('--universal') || (args.includes('--universal-if-available') &&
    exists(resolve(root,'outputs/native',rulesName(other))))
}
async function bundle({sha,revision}, universal=false, read=file) {
  if (!/^[a-f0-9]{40}$/.test(sha) || !Number.isSafeInteger(revision) || revision<1) throw Error('无效的版本信息')
  if (!['linux','win32'].includes(process.platform) || process.arch!=='x64') throw Error('需要 Linux 或 Windows x64')
  const zip = new ZipFile()
  zip.on('error',error=>zip.outputStream.destroy(error))
  function add(name,content,mode=0o644) {
    if (!content.length) throw Error('空文件 '+name)
    // Use native DEFLATE to keep this build within older updaters' 64 MiB limit.
    zip.addBuffer(Buffer.isBuffer(content)?content:Buffer.from(content),name,{
      mode:0o100000|mode,compressionLevel:9
    })
  }
  add('README.md',read('server/php/README.md'))
  add('bootstrap.php',read('server/php/bootstrap.php'))
  add('update.php',"<?php\nrequire __DIR__.'/bootstrap.php';\nrequire TB_APP.'/server/php/scheduled.php';\n")
  add('install.php',"<?php\nrequire __DIR__.'/bootstrap.php';\nrequire TB_APP.'/server/php/install.php';\n")
  add('public/index.php',"<?php\nrequire dirname(__DIR__).'/bootstrap.php';\nrequire TB_APP.'/server/php/public/index.php';\n")
  const files = {}
  let total = 0
  function addApp(name,content,mode) {
    total += content.length
    checkEntry(name,content.length,total)
    add('app/'+name,content,mode)
    files[name] = hash(content)
  }
  for (const name of sources) {
    addApp(name,read(name))
  }
  for (const platform of universal ? ['linux','win32'] : [process.platform]) {
    const name = rulesName(platform)
    const content = read((platform===process.platform?'target/release/':'outputs/native/')+name)
    if (universal && !(platform==='win32' ? windowsX64(content) : linuxX64(content))) {
      throw Error('规则程序不是有效的 x64 可执行文件：'+name)
    }
    if (!universal && (platform==='win32' ? content.toString('ascii',0,2)!=='MZ' : content.readUInt32BE(0)!==0x7f454c46)) {
      throw Error('规则程序平台不匹配')
    }
    addApp('target/release/'+name,content,0o755)
  }
  add('app/manifest.json',JSON.stringify({format:1,sha,revision,files}))
  zip.end()
  const bytes = await buffer(zip.outputStream)
  checkDownload(bytes.length)
  return bytes
}
if (require.main===module) bundle(version(),universalRequested(process.argv.slice(2))).then(bytes=>{
  writeFileSync(resolve(root,'outputs/ThinkBeyond-Admin.zip'),bytes)
  console.log('ThinkBeyond-Admin.zip',bytes.length,hash(bytes))
})
module.exports = {bundle,sources,version,universalRequested}
