'use strict'
require('./local-only.cjs')(process.env)
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const {execFileSync, execSync} = require('node:child_process')
const Zip = require('jszip')
const {sources: serviceSources} = require('../server/php/package.cjs')

const root = path.resolve(__dirname, '..')
const read = file => fs.readFileSync(path.join(root, file))
const zip = new Zip()
let phase = 'collect sources'

// Child messages can include local paths. Report only known error categories.
function failureCategory(error) {
  if (['ENOENT','EACCES','EPERM','ENOSPC','EIO','ENOBUFS','ETIMEDOUT'].includes(error?.code)) return error.code
  if (phase === 'install locked dependencies offline') {
    const output = String(error?.stdout) + '\n' + String(error?.stderr)
    const code = /\bERR_PNPM_(?:NO_OFFLINE_TARBALL|NO_OFFLINE_META|OUTDATED_LOCKFILE|FROZEN_LOCKFILE_WITH_OUTDATED_LOCKFILE|TARBALL_INTEGRITY|LOCKFILE_MISSING_DEPENDENCY)\b/.exec(output)
    if (code) return code[0]
  }
  if (Number.isInteger(error?.status)) return 'command failed'
  if (phase === 'compare rebuilt pages') return 'output mismatch'
  return 'validation failed'
}

// Package source inputs, never local databases, browser state or exported gifts.
function add(file) {
  const source = read(file)
  if (/\.(js|cjs|mjs|py|rs|php|sql|md|html|css|toml|yaml|json)$/.test(file) &&
      /(?:[A-Z]:[\\/]Users[\\/]|[\\/](?:\.codex|generated_images)[\\/])/i.test(source.toString('utf8'))) {
    throw new Error('Unexpected machine-specific path in ' + file)
  }
  zip.file(file, source)
}
function addFiles(dir, pattern) {
  for (const file of fs.readdirSync(path.join(root, dir), {withFileTypes: true})) {
    if (file.isFile() && pattern.test(file.name)) add(dir + '/' + file.name)
  }
}

async function buildArchive() {
  const files = [
    'README.md', 'AGENTS.md', 'CONTRIBUTING.md', '.gitignore', '.gitattributes',
    'docs/archive/ENGINE-BASELINE.md', 'docs/AI-ENGINE-PLAN.md', 'docs/CLIENTS.md', 'docs/3D-ENGINE-PLAN.md',
    'android/AndroidManifest.xml', 'android/MainActivity.java', 'work/android.cjs',
    'work/build-clients.cjs', 'work/test-clients.cjs', 'work/client-roles.test.cjs', 'work/portrait.test.cjs',
    'work/startup.test.cjs', 'work/live-preview.cjs', 'work/artwork.cjs', 'work/android-library.test.cjs',
    'work/model.test.cjs', 'work/modeling.test.cjs',
    'docs/ADMIN-UPGRADE-PLAN.md','docs/archive/MODEL-PRICING.md','docs/model-cost.html','docs/EFFECT-PRESETS.md',
    'docs/GUIDED-CREATION-PLAN.md','docs/MOBILE-PLATFORM-PLAN.md','docs/PLAN-STATUS.md',
    'docs/STUDIO-UI-PLAN.md','docs/studio/forest.svg','docs/studio/scene.svg',
    'Cargo.toml', 'Cargo.lock', 'package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml',
    'desktop/README.md', 'desktop/MCP.md', 'desktop/src-tauri/Cargo.toml', 'desktop/src-tauri/build.rs',
    'desktop/src-tauri/src/player.rs', 'desktop/src-tauri/src/window.rs',
    'desktop/src-tauri/src/updates.rs', 'desktop/src-tauri/src/main.rs', 'desktop/src-tauri/src/project.rs', 'desktop/src-tauri/src/publication.rs',
    'desktop/src-tauri/tauri.conf.json',
    'desktop/src-tauri/capabilities/default.json',
    'work/local-only.cjs', 'work/version.cjs', 'work/team.test.cjs', 'work/desktop.cjs', 'work/native-art.cjs', 'work/desktop.test.cjs', 'work/README.md', 'work/build.cjs', 'work/browser.cjs', 'work/board.cjs',
    'work/book.cjs', 'work/studio-perf.cjs', 'work/check.cjs', 'work/edge.cjs', 'work/layout.cjs',
    'work/effects.test.cjs', 'work/mcp.test.cjs',
    'work/offline-games.test.cjs', 'work/wasm.test.cjs', 'work/platform.test.cjs', 'work/fish.test.cjs', 'work/bubble.test.cjs', 'work/arcade.test.cjs', 'work/covers.cjs', 'work/package.cjs', 'work/normalize.py', 'work/proof.py'
  ]
  for (const file of files) add(file)
  // Only versioned preview inputs belong here. The local store and dist are private.
  for (const file of [
    'docs/CLOUD-PLATFORM-DESIGN.md', 'content/a03-wood-lights/manifest.json',
    'content/a03-wood-lights/assets/cover.webp', 'crates/weft-spec/README.md',
    'crates/weft-spec/tests/fixtures/a03/manifest.json', 'crates/weft-wasm/README.md',
    'crates/weft-wasm/build.rs', 'crates/weft-wasm/tests/abi.mjs',
    'work/src/cloud-protocol.mjs', 'work/src/cloud-route.mjs'
  ]) add(file)
  for (const file of [
    'README.md', 'build.mjs', 'certificate.ps1', 'export.mjs', 'export.test.mjs',
    'fixture.mjs', 'main.mjs', 'pack.mjs', 'pack.test.mjs', 'preview.test.mjs',
    'publish.mjs', 'recovery.test.mjs', 'store.mjs', 'store.test.mjs'
  ]) add('preview-server/' + file)
  addFiles('desktop/src-tauri/src/mcp', /^[\w-]+\.rs$/)
  addFiles('work/clients', /^[\w-]+\.(js|css|html)$/)
  // Reuse the admin release manifest for the PHP runtime and the admin UI.
  for (const file of serviceSources) if (file.startsWith('server/')) add(file)
  for (const file of ['README.md','library.cjs','agent-catalog.cjs','editor.css','editor.js']) add('server/' + file)
  for (const file of ['README.md','bootstrap.php','init.php','start.php','build.cjs','editor-page.cjs','package.cjs','package-limits.cjs','lab.cjs',
    'fixtures/legacy-v9.sql','fixtures/mock-provider.php','community-cases.cjs','work-cases.cjs',
    'agents.test.cjs','asset-browser.test.cjs','asset-cases.cjs','assets.test.cjs','browser.test.cjs','budget.test.cjs','community.test.cjs','compute.test.cjs',
    'compute-browser.test.cjs','compute-editor.test.cjs','downloads.test.cjs','install.test.cjs',
    'legacy.test.cjs','mail.test.cjs','package.test.cjs','risk.test.cjs','setup.test.cjs',
    'smoke.test.cjs','teams.test.cjs','update.test.cjs']) add('server/php/' + file)
  add('crates/weft-engine/src/render/spatial_effect.rs')
  zip.file('work/version.json',JSON.stringify(require('./version.cjs').snapshot(read('outputs/ThinkBeyond.html'))))
  for (const {file} of require('./models/catalog.cjs')()) add('work/models/generated/'+file)
  for (const name of ['weft-spec', 'weft-rules', 'weft-engine', 'weft-wasm', 'weft-rabbit', 'weft-clockout', 'ambervale', 'weft-billiards', 'weft-multiplayer', 'weft-camera', 'weft-model']) {
    const dir = 'crates/' + name
    add(dir + '/Cargo.toml')
    addFiles(dir + '/src', /^[\w-]+\.(rs|glsl|vert|frag)$/)
    if (fs.existsSync(path.join(root, dir, 'tests'))) addFiles(dir + '/tests', /^[\w-]+\.rs$/)
  }
  for (const dir of ['weft-spec/src/bin', 'weft-spec/src/package', 'weft-engine/src/physics', 'weft-engine/src/run', 'weft-engine/src/scene', 'weft-wasm/src/bin', 'weft-wasm/src/bridge', 'weft-model/examples']) {
    addFiles('crates/' + dir, /^[\w-]+\.rs$/)
  }
  addFiles('crates/weft-camera/src', /^[\w-]+\.(glsl|frag|vert)$/)
  add('crates/weft-engine/tests/fixtures/rescue.json')
  addFiles('work/multiplayer', /^[\w.-]+\.(js|cjs|css|html|md)$/)
  addFiles('work/racing', /^[\w-]+\.(mjs|cjs|js|css|toml|html|md)$/)
  addFiles('work/racing/src', /^[\w-]+\.(rs|vert|frag)$/)
  addFiles('work/models', /^[\w.-]+\.(cjs|mjs|css|json)$/)
  addFiles('work/billiards', /^[\w.-]+\.(cjs|mjs|js|css|html|md)$/)
  addFiles('crates/weft-billiards/src', /^[\w-]+\.(vert|frag)$/)
  add('crates/weft-billiards/src/game/tests.rs')
  addFiles('work/ambervale', /^[\w.-]+\.(cjs|js|css|html|md)$/)
  add('work/standalone.cjs')
  addFiles('work/physics', /^[\w.-]+\.(js|cjs|css|html)$/)
  add('docs/PHYSICS-PRESETS-PLAN.md')
  add('work/rabbit/models.mjs')
  add('work/clockout/models.mjs')
  add('work/clockout/catalog.json')
  add('outputs/' + require('./clockout/catalog.json').file)
  add('work/rabbit/catalog.json')
  add('outputs/' + require('./rabbit/catalog.json').file)
  for (const game of require('./standalone.cjs')) {
    add('work/' + game.cover)
    addFiles('work/' + game.dir, /^[\w.-]+\.(js|cjs|css|html|md)$/)
    if (game.threeFiles) {
      const {lib, license} = game.threeFiles()
      const vendor = 'work/' + game.dir + '/vendor/'
      zip.file(vendor + 'three.cjs', fs.readFileSync(lib))
      zip.file(vendor + 'LICENSE', fs.readFileSync(license))
    }
  }
  addFiles('work/src', /^[\w-]+\.(js|cjs|css|html|md)$/)
  add('work/shrine/eci.json')
  add('work/art.cjs')
  for (const name of require('./art.cjs')) add('work/art/' + name + '.webp')
  addFiles('work/shrine', /^[\w-]+\.mjs$/)
  addFiles('work/art/standalone', /^[\w-]+\.webp$/)
  add('work/art/ThinkBeyond.svg')
  add('work/player.test.cjs')
  add('work/spatial-effects.test.cjs')
  addFiles('work/media', /^import-[a-z]+\.[cm]js$/)
  for (const folder of ['vfx','sprites','motions','actors']) {
    addFiles('work/media/'+folder, /^[\w-]+\.(webp|glb|mjs|json|md)$/)
  }
  add('work/detail.test.cjs')
  add('work/badminton.test.cjs')
  add('work/duel.test.cjs')
  add('work/duo.test.cjs')
  add('work/spatial.test.cjs')
  addFiles('work', /^mobile(?:-[\w-]+)?\.test\.cjs$/)
  add('work/creator-guide.test.cjs')
  add('work/scene-editor.test.cjs')
  const shots = /^(child|discover|forkStudio|giftStudio|home|mine|mobileHome|mobilePlay|mobileStudio|params|player|publish|published|remix|studio)$/
  if (fs.existsSync(path.join(root, 'work/shots'))) {
    for (const file of fs.readdirSync(path.join(root, 'work/shots'))) {
      if (file.endsWith('.png') && shots.test(path.basename(file, '.png'))) add('work/shots/' + file)
    }
  }
  if (['work/review.html', 'work/print-images'].every(f => fs.existsSync(path.join(root, f)))) {
    add('work/review.html')
    for (const file of fs.readdirSync(path.join(root, 'work/print-images'))) {
      if (file.endsWith('.jpg') && shots.test(path.basename(file, '.jpg'))) add('work/print-images/' + file)
    }
  }
  phase = 'compress sources'
  return zip.generateAsync({type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: {level: 6}})
}

async function verify(data) {
  phase = 'verify CRC and extract'
  const files = await Zip.loadAsync(data, {checkCRC32: true})
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'thinkbeyond-rebuild-'))
  try {
    for (const [name, file] of Object.entries(files.files)) {
      if (file.dir) continue
      const dest = path.resolve(temp, name)
      if (!dest.startsWith(temp + path.sep)) throw new Error('Unexpected archive path')
      fs.mkdirSync(path.dirname(dest), {recursive: true})
      fs.writeFileSync(dest, await file.async('nodebuffer'))
    }
    // Windows runners can put the checkout and the temp directory on different
    // drives. pnpm defaults to a separate store per drive. Its CLI reports the
    // versioned directory, while store-dir expects the parent.
    phase = 'locate project dependency store'
    const store = execSync('pnpm store path', {cwd: root, encoding: 'utf8', stdio: 'pipe'}).trim()
    if (!path.isAbsolute(store) || !/^v\d+$/.test(path.basename(store))) {
      throw new Error('Cannot determine the versioned pnpm store for the offline rebuild')
    }
    const storeDir = path.dirname(store)
    phase = 'install locked dependencies offline'
    execSync('pnpm install --offline --frozen-lockfile --ignore-scripts',
      {cwd: temp, stdio: 'pipe', env: {...process.env,
        PNPM_CONFIG_STORE_DIR: storeDir, npm_config_store_dir: storeDir}})
    phase = 'rebuild HTML'
    execFileSync(process.execPath, ['work/build.cjs', 'outputs/ThinkBeyond.html'], {
      cwd: temp, stdio: 'ignore', env: {...process.env, CARGO_NET_OFFLINE: 'true'}
    })
    // Validate the PHP site's build inputs without starting a server or requiring a local database.
    phase = 'build PHP service and check admin inputs'
    execFileSync(process.execPath, ['server/php/build.cjs'], {cwd: temp, stdio: 'ignore'})
    for (const file of serviceSources) {
      const source = fs.statSync(path.join(temp, file))
      if (!source.isFile() || !source.size) throw new Error('Missing admin package input ' + file)
    }
    phase = 'compare rebuilt pages'
    const rebuilt = fs.readFileSync(path.join(temp, 'outputs', 'ThinkBeyond.html'))
    if (!read('outputs/ThinkBeyond.html').equals(rebuilt)) throw new Error('HTML rebuild mismatch')
    for (const name of ['android/dist/index.html','desktop/src-tauri/dist/mobile.html','outputs/ThinkBeyond-Gallery.html']) {
      if (!read(name).equals(fs.readFileSync(path.join(temp, name)))) throw new Error(name + ' rebuild mismatch')
    }
    if (!read('outputs/ThinkBeyond-Key.html').equals(fs.readFileSync(path.join(temp,'outputs','ThinkBeyond-Key.html')))) throw new Error('Model preview rebuild mismatch')
    if (!read('outputs/ThinkBeyond-Fish.html').equals(fs.readFileSync(path.join(temp,'outputs','ThinkBeyond-Fish.html')))) throw new Error('Fish rebuild mismatch')
    if (!read('outputs/ThinkBeyond-Bubble.html').equals(fs.readFileSync(path.join(temp,'outputs','ThinkBeyond-Bubble.html')))) throw new Error('Bubble rebuild mismatch')
    for (const {name} of [{name:'ThinkBeyond-Physics.html'}, ...require('./standalone.cjs')]) {
      const page = fs.readFileSync(path.join(temp, 'outputs', name))
      if (!read('outputs/' + name).equals(page)) throw new Error(name + ' rebuild mismatch')
    }
    console.log('Verified archive checksums and byte-identical rebuilt HTML', data.length, 'bytes')
  } finally {
    fs.rmSync(temp, {recursive: true, force: true})
  }
}

;(async () => {
  const data = await buildArchive()
  await verify(data)
  phase = 'write verified archive'
  fs.writeFileSync(path.join(root, 'outputs', 'ThinkBeyond-Source.zip'), data)
})().catch(error => {
  console.error('Packaging failed: ' + phase + ' (' + failureCategory(error) + ')')
  process.exitCode = 1
})
