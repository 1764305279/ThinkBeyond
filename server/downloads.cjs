'use strict'
const {createHash} = require('node:crypto')
const {readFile, stat, open} = require('node:fs/promises')
const {join} = require('node:path')
const {pipeline} = require('node:stream/promises')
const {check} = require('./common.cjs')
const names = ['ThinkBeyond.exe', 'ThinkBeyond.msi', 'ThinkBeyond-Player-debug.apk']

// Read the same atomically published directory as the PHP service. No remote access on public requests.
async function index(root) {
  if (!root) return null
  try {
    const pointer = join(root, 'current.json')
    if ((await stat(pointer)).size > 4096) return null
    const {tag, version, dir, files} = JSON.parse(await readFile(pointer, 'utf8'))
    if (typeof tag !== 'string' || !/^main-[a-f0-9]{12}$/.test(tag) ||
        typeof version !== 'string' || !/^\d{1,5}\.\d{1,5}\.[1-9]\d{0,4}$/.test(version) ||
        typeof dir !== 'string' || !/^[a-f0-9]{16}$/.test(dir)) return null
    const clean = {}
    for (const name of names) {
      const {size, sha256} = files[name]
      if (!Number.isSafeInteger(size) || size < 1 || size > 67108864 || typeof sha256 !== 'string' ||
          !/^[a-f0-9]{64}$/.test(sha256) || (await stat(join(root,dir,name))).size !== size) return null
      clean[name] = {size, sha256}
    }
    return {tag, version, dir, files:clean}
  } catch { return null }
}

async function serveDownload(res, root, key, head) {
  const active = await index(root)
  if (key === 'index.json') return active ? {tag:active.tag, version:active.version, files:active.files} : {tag:null}
  check(active && key.startsWith(active.tag + '/'), '该下载版本不可用，请刷新下载页。', 404)
  const name = key.slice(active.tag.length+1)
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox")
  if (name === 'SHA256SUMS.txt') {
    res.setHeader('Content-Type','text/plain; charset=utf-8')
    res.setHeader('Content-Disposition','attachment; filename="SHA256SUMS.txt"')
    res.end(names.map(n=>active.files[n].sha256+'  '+n+'\n').join(''))
    return
  }
  check(names.includes(name),'没有此安装包。',404)
  const file = await open(join(root,active.dir,name),'r')
  try {
    const hash = createHash('sha256')
    for await (const chunk of file.createReadStream({autoClose:false})) hash.update(chunk)
    check(hash.digest('hex') === active.files[name].sha256,'安装包校验失败，已停止分发。',503)
    res.setHeader('Content-Type','application/octet-stream')
    res.setHeader('Content-Disposition','attachment; filename="'+name+'"')
    res.setHeader('Content-Length',active.files[name].size)
    if (head) res.end()
    else await pipeline(file.createReadStream({start:0,autoClose:false}),res)
  } finally { await file.close() }
}
module.exports = {serveDownload}
