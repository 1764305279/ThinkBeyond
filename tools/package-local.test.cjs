'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const {spawnSync} = require('node:child_process')

const script = join(__dirname, 'package-local.ps1')
const source = readFileSync(script, 'utf8')
test('local release builds bind both clients to main and require every gate before handoff', () => {
  const steps = ['Assert-Checkout $commit', 'git rev-list --count HEAD', '$env:GITHUB_RUN_NUMBER = $revision',
    'install --frozen-lockfile', 'pnpm.cmd test', 'node work/android.cjs', 'apksigner.bat" verify',
    'zipalign.exe" -c', 'aapt.exe" dump badging', 'run test:browser', 'run test:multiplayer', 'run test:service',
    'run test:team', 'run test:desktop', 'run package', 'release-gates.cjs windows',
    'server/php/package.cjs --universal', 'run desktop:build', 'bundle/nsis/ThinkBeyond_', 'assets.get',
    'release-gates.cjs prepare', 'release-gates.cjs verify', 'Assert-Checkout $commit', '-Destination $receipt']
  let previous = -1
  for (const step of steps) {
    const index = source.indexOf(step, previous + 1)
    assert.ok(index > previous, step)
    previous = index
  }
  assert.doesNotMatch(source, /upload-release|\.msi\b|gh release|workflow_dispatch/i)
  const snippets = [...source.matchAll(/node -e @'\r?\n([\s\S]*?)\r?\n'@/g)]
  assert.equal(snippets.length, 2)
  for (const [,snippet] of snippets) assert.doesNotThrow(() => new Function(snippet))
})

test('local packaging rejects a hosted run before touching any artifacts', {skip:process.platform !== 'win32'}, () => {
  const result = spawnSync('pwsh', ['-NoProfile','-NonInteractive','-File',script], {
    env:{...process.env, GITHUB_ACTIONS:'true'}, encoding:'utf8', timeout:15000
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /Build locally on Windows x64/)
})

test('CI is blocked before input checks, disabled CI reaches the local preflight',
  {skip:process.platform !== 'win32'}, () => {
    for (const ci of ['true', '1', 'yes', 'false', '0', 'off', '']) {
      // An incomplete pair always stops this probe before Git and any build.
      const result = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-File', script, '-LinuxRules', 'fixture'], {
        env:{...process.env, GITHUB_ACTIONS:'', CI:ci}, encoding:'utf8', timeout:15000
      })
      assert.equal(result.status, 1, ci)
      assert.match(result.stderr, ['true','1','yes'].includes(ci)
        ? /Build locally on Windows x64/ : /Supply the tested Linux binary/, ci)
    }
  })

test('source and admin packagers reject direct CI invocation before collecting files', () => {
  for (const file of ['work/package.cjs', 'server/php/package.cjs']) {
    const result = spawnSync(process.execPath, [join(__dirname, '..', file)], {
      cwd: __dirname, env: {CI:'true'}, encoding:'utf8'
    })
    assert.equal(result.status, 1)
    assert.match(result.stderr, /outside CI/)
  }
})

test('Windows requires a readable file version matching the installer', () => {
  const name = 'ThinkBeyond_0.4.678_x64-setup.exe'
  const bytes = Buffer.from('installer fixture')
  const assets = new Map([['ThinkBeyond.exe', bytes]])
  // Load the reader with an in-memory pair, without running an installer.
  const reader = readFileSync(join(__dirname,'release-gates-windows.cjs'),'utf8')
  const mod = {exports:{}}
  const files = {
    lstatSync: () => ({isDirectory:()=>true, isFile:()=>true}),
    readdirSync: () => [name], readFileSync: () => bytes
  }
  require('node:vm').runInNewContext(reader, {
    module:mod, require:id => id === 'node:fs' ? files : require(id)
  })
  const check = file => mod.exports.checkInstallers('fixture', assets, '0.4.678',
    () => ({product:'ThinkBeyond', exe:'0.4.678', file}))
  for (const file of [undefined, null, '', '   ', '0.4.677', '0.4.678.1']) {
    assert.throws(() => check(file), /version resource mismatch/)
  }
  check('0.4.678')
  check('0.4.678.0')
})

test('slow mobile startup has its own 30s budget and keeps 5s controls', async () => {
  const mobile = readFileSync(join(__dirname,'../work/mobile.test.cjs'), 'utf8')
  const player = mobile.slice(mobile.indexOf('async function openPlayer('), mobile.indexOf('// Observe pointer'))
  const page = {
    setDefaultTimeout(ms) { this.timeout = ms },
    on(){}, context:() => ({setOffline(){}}), clock:{install(){}, pauseAt(){}},
    goto(url, options) {
      const navigation = options?.timeout ?? this.timeout
      assert.ok(navigation >= 8000, 'slow initial load timed out')
      assert.equal(navigation, 30000)
    },
    locator:() => ({first:() => ({tap(){}})}),
    click(){ assert.equal(this.timeout, 5000) }
  }
  const open = require('node:vm').runInNewContext(player + '\nopenPlayer', {
    browser:{newPage:()=>page}, portrait:{}, url:'about:blank',
    control:()=>({tap(){}}), state(){}, assert
  })
  await open({after(){}})
})

function sourceFixture(store) {
  const source = readFileSync(join(__dirname,'../work/package.cjs'), 'utf8')
  const events = [], errors = []
  const deps = {
    './local-only.cjs':require('../work/local-only.cjs'),
    'node:path':require('node:path').win32,
    'node:os':{tmpdir:()=> 'C:\\temp'},
    'node:fs':{
      readFileSync(){throw Object.assign(Error('fixture details'), {code:'ENOENT'})},
      mkdtempSync:()=> 'C:\\temp\\extract', rmSync(){},
      writeFileSync(){events.push('unexpected write')}
    },
    jszip:class { static async loadAsync() {return {files:{}}} },
    '../server/php/package.cjs':{sources:[]},
    'node:child_process':{
      execSync(cmd, options) {
        events.push({cmd,options})
        if (cmd === 'pnpm store path') return store
        throw Object.assign(Error('fixture details'), {status:1, stdout:'ERR_PNPM_NO_OFFLINE_TARBALL fixture details'})
      }
    }
  }
  const context = require('node:vm').createContext({
    __dirname:'D:\\project\\work', process:{env:{}}, require:id=>deps[id],
    console:{error:(...args)=>errors.push(args.join(' '))}
  })
  const run = script => require('node:vm').runInContext(script, context)
  return {events, errors, context, run, source}
}

test('source collection failures report the stage and category without raw details', async () => {
  const f = sourceFixture()
  await f.run(f.source)
  assert.equal(f.context.process.exitCode, 1)
  assert.deepEqual(f.events, [])
  assert.deepEqual(f.errors, ['Packaging failed: collect sources (ENOENT)'])
})

test('offline rebuild keeps the checkout store across drives and fails closed', async () => {
  for (const store of ['D:\\pnpm store\\v11', 'relative\\v11', 'D:\\pnpm store']) {
    const f = sourceFixture(store)
    const start = f.source.indexOf(';(async () => {')
    assert.ok(start > 0)
    f.run(f.source.slice(0, start))
    const reason = await f.run('verify(null).catch(e => phase + " (" + failureCategory(e) + ")")')
    assert.equal(f.events[0].options.cwd, 'D:\\project')
    if (store !== 'D:\\pnpm store\\v11') {
      assert.equal(f.events.length, 1)
      assert.equal(reason, 'locate project dependency store (validation failed)')
      continue
    }
    assert.equal(reason, 'install locked dependencies offline (ERR_PNPM_NO_OFFLINE_TARBALL)')
    assert.equal(f.run("failureCategory({status:1, stderr:'ERR_PNPM_UNKNOWN fixture details'})"), 'command failed')
    assert.equal(f.events.length, 2)
    const {cmd,options} = f.events[1]
    assert.equal(cmd, 'pnpm install --offline --frozen-lockfile --ignore-scripts')
    assert.equal(options.cwd, 'C:\\temp\\extract')
    assert.equal(options.env.PNPM_CONFIG_STORE_DIR, 'D:\\pnpm store')
    assert.equal(options.env.npm_config_store_dir, 'D:\\pnpm store')
    assert.equal(options.stdio, 'pipe')
  }
})
