'use strict'
const {createHash} = require('node:crypto')
const {readFileSync} = require('node:fs')
const {checkDownload} = require('../server/php/package-limits.cjs')
const {join} = require('node:path')

const manifest = 'SHA256SUMS.txt'
const player = 'ThinkBeyond-Player-debug.apk'
const sha256 = data => createHash('sha256').update(data).digest('hex')
const sums = entries => Buffer.from(entries.map(([name, hash]) => hash + '  ' + name + '\n').join(''))

function collect(directory, desktop, android = false, multiplayer = false) {
  const names = ['ThinkBeyond.html', 'ThinkBeyond-Source.zip', 'ThinkBeyond-Admin.zip']
  if (multiplayer) names.push('ThinkBeyond-Multiplayer.zip')
  if (desktop) names.push('ThinkBeyond.exe')
  if (android) names.push(player)
  const files = new Map()
  for (const name of names) {
    const data = readFileSync(join(directory, name))
    if (!data.length) throw Error('Empty release asset: ' + name)
    if (name === 'ThinkBeyond-Admin.zip') checkDownload(data.length)
    files.set(name, data)
  }
  files.set(manifest, sums([...files].map(([name, data]) => [name, sha256(data)])))
  return files
}

function github(repo, token) {
  return async (path, method = 'GET', data) => {
    const upload = Buffer.isBuffer(data)
    const host = upload ? 'uploads.github.com' : 'api.github.com'
    const res = await fetch('https://' + host + '/repos/' + repo + path, {
      method,
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': upload ? 'application/octet-stream' : 'application/json'
      },
      body: upload ? data : JSON.stringify(data),
      signal: AbortSignal.timeout(120000)
    })
    if (res.status === 404 && method === 'GET' && path.startsWith('/git/ref/tags/')) return null
    if (!res.ok) throw Error(method + ' ' + path + ' returned HTTP ' + res.status)
    if (res.status !== 204) return res.json()
  }
}

// GitHub's tag lookup omits unpublished drafts. Resume only our own draft for this commit.
async function findRelease(api, tag) {
  for (let page = 1; ; page++) {
    const batch = await api('/releases?per_page=100&page=' + page)
    const match = batch.find(item => item.tag_name === tag)
    if (match || batch.length < 100) return match
  }
}

function checkAssets(release, files) {
  const hashes = []
  if (release.assets.length !== files.size) throw Error('Unexpected release asset count')
  for (const name of files.keys()) {
    const asset = release.assets.find(a => a.name === name)
    if (asset?.state !== 'uploaded' || !asset.size || !/^sha256:[0-9a-f]{64}$/.test(asset.digest)) {
      throw Error('Missing or incomplete release asset: ' + name)
    }
    const hash = asset.digest.slice(7)
    // ZIP timestamps and temporary APK signatures can change on a rerun.
    if (release.draft && (hash !== sha256(files.get(name)) || asset.size !== files.get(name).length)) {
      throw Error('Upload mismatch: ' + name)
    }
    if (name === manifest) {
      if (hash !== sha256(sums(hashes))) throw Error('Invalid published checksums')
    } else hashes.push([name, hash])
  }
}

async function publish({api, repo, sha, run, files, installerVersion}) {
  if (files.has('ThinkBeyond.exe') && (typeof installerVersion !== 'string' ||
      !/^\d+\.\d+\.[1-9]\d*$/.test(installerVersion) || installerVersion.split('.')[2] !== run)) {
    throw Error('Invalid installer version')
  }
  if (!/^[a-f0-9]{40}$/.test(sha)) throw Error('Invalid commit SHA')
  const tag = 'main-' + sha.slice(0, 12)
  const title = '思无界 ThinkBeyond · ' + tag
  const url = 'https://github.com/' + repo
  const tagRef = () => api('/git/ref/tags/' + tag)
  const existing = await tagRef()
  if (existing && existing.object.sha !== sha) throw Error('Tag belongs to another commit')
  let release = existing ? await api('/releases/tags/' + tag) : await findRelease(api, tag)
  if (!release) {
    const body = [
      '下载 `ThinkBeyond.html` 后用浏览器打开，即可离线创作和试玩。',
      files.has('ThinkBeyond-Multiplayer.zip') && '好友联机请下载 ThinkBeyond-Multiplayer.zip，解压后按包内 README 在可信局域网开房。',
      files.has('ThinkBeyond.exe') && 'Windows 版 ' + installerVersion + ' 请下载 ThinkBeyond.exe 安装。',
      files.has(player) && '安卓玩家 `' + player + '` 为 Android 8.0 及以上测试版。每次构建使用一次性签名，不能覆盖安装其他构建。卸载会清除本机数据，请先保留作品文件。',
      '管理后台下载 `ThinkBeyond-Admin.zip`，支持 Windows 和 Linux x64。请按包内 README 使用 PHP 8.6 和 MySQL 安装。',
      '源码包 `ThinkBeyond-Source.zip` 已通过解压重建检查。文件校验值见 `SHA256SUMS.txt`。',
      '[主线提交 ' + sha + '](' + url + '/commit/' + sha + ') · 本机构建 r' + run
    ].filter(Boolean).join('\n\n')
    release = await api('/releases', 'POST', {
      tag_name: tag, name: title, target_commitish: sha, draft: true, body
    })
  }
  if (release.name !== title || release.target_commitish !== sha || release.prerelease) {
    throw Error('Release metadata conflict')
  }
  if (release.draft) {
    const path = '/releases/' + release.id
    for (const [name, data] of files) {
      const old = release.assets.find(asset => asset.name === name)
      if (old?.state === 'uploaded' && old.digest === 'sha256:' + sha256(data)) continue
      if (old) await api('/releases/assets/' + old.id, 'DELETE')
      await api(path + '/assets?name=' + encodeURIComponent(name), 'POST', data)
    }
    const draft = await api(path)
    if (!draft.draft) throw Error('Draft changed during upload')
    checkAssets(draft, files)
    const main = await api('/git/ref/heads/main')
    release = await api(path, 'PATCH', {draft: false, make_latest: String(main.object.sha === sha)})
  }
  if (release.draft || release.prerelease || (await tagRef())?.object.sha !== sha) {
    throw Error('Published tag verification failed')
  }
  checkAssets(release, files)
  return release.html_url
}

module.exports = {collect, publish}

if (require.main === module) {
  require('../work/local-only.cjs')(process.env)
  const {GITHUB_REPOSITORY: repo, GITHUB_SHA: sha, GITHUB_RUN_NUMBER: run, GH_TOKEN} = process.env
  if (!GH_TOKEN || !repo || !run || repo !== '1764305279/ThinkBeyond' || process.env.THINKBEYOND_RELEASE_SHA !== sha) throw Error('Expected a verified local main release')
  const {files, installerVersion} = require('./release-gates.cjs').verifiedUpload(process.cwd(), process.env)
  publish({installerVersion, api: github(repo, GH_TOKEN), repo, sha, run, files})
    .then(url => console.log('Verified release', url))
    .catch(error => { console.error(error.message); process.exitCode = 1 })
}
