'use strict'
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const {execFileSync, execSync} = require('node:child_process')
const Zip = require('jszip')

const root = path.resolve(__dirname, '..')
const read = file => fs.readFileSync(path.join(root, file))
const zip = new Zip()
let phase = 'collect sources'

// Package source inputs, never local databases, browser state or exported gifts.
function add(file) {
  const source = read(file)
  if (/\.(js|cjs|mjs|py|rs|md|html|css|toml|yaml|json)$/.test(file) &&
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
    'README.md', 'CONTRIBUTING.md', '.gitignore', '.gitattributes',
    'docs/archive/ENGINE-BASELINE.md', 'docs/AI-ENGINE-PLAN.md', 'docs/CLIENTS.md', 'docs/3D-ENGINE-PLAN.md',
    'android/AndroidManifest.xml', 'android/MainActivity.java', 'work/android.cjs',
    'work/build-clients.cjs', 'work/test-clients.cjs', 'work/client-roles.test.cjs', 'work/portrait.test.cjs',
    'work/startup.test.cjs', 'work/live-preview.cjs', 'work/artwork.cjs', 'work/android-library.test.cjs',
    'work/model.test.cjs', 'work/modeling.test.cjs',
    'docs/ADMIN-UPGRADE-PLAN.md','docs/archive/MODEL-PRICING.md','docs/model-cost.html',
    'docs/GUIDED-CREATION-PLAN.md','docs/MOBILE-PLATFORM-PLAN.md','docs/PLAN-STATUS.md',
    'docs/STUDIO-UI-PLAN.md','docs/studio/forest.svg','docs/studio/scene.svg',
    'Cargo.toml', 'Cargo.lock', 'package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml',
    'desktop/README.md', 'desktop/src-tauri/Cargo.toml', 'desktop/src-tauri/build.rs',
    'desktop/src-tauri/src/updates.rs', 'desktop/src-tauri/src/main.rs', 'desktop/src-tauri/src/project.rs', 'desktop/src-tauri/src/publication.rs',
    'desktop/src-tauri/tauri.conf.json',
    'desktop/src-tauri/capabilities/default.json',
    'work/version.cjs', 'work/team.test.cjs', 'work/desktop.cjs', 'work/desktop.test.cjs', 'work/README.md', 'work/build.cjs', 'work/browser.cjs', 'work/board.cjs',
    'work/book.cjs', 'work/check.cjs', 'work/edge.cjs', 'work/layout.cjs', 'work/live-preview.cjs',
    'work/build-clients.cjs', 'work/startup.test.cjs',
    'work/offline-games.test.cjs', 'work/wasm.test.cjs', 'work/platform.test.cjs', 'work/fish.test.cjs', 'work/bubble.test.cjs', 'work/arcade.test.cjs', 'work/covers.cjs', 'work/package.cjs', 'work/normalize.py', 'work/proof.py'
  ]
  for (const file of files) add(file)
  addFiles('desktop/src-tauri/src/mcp', /^[\w-]+\.rs$/)
  addFiles('work/clients', /^[\w-]+\.(js|css|html)$/)
  for (const file of ['README.md','core.php','accounts.php','mail.test.cjs','models.php','reviews.php','reports.php',
    'agents.php','teams.php','downloads.php','download.php','mail.php',
    'jobs.php','schema.sql','install.php','init.php','start.php','public/index.php','bootstrap.php',
    'assets.php','assets.test.cjs',
    'community.php','community.test.cjs','github.php','updates.php','scheduled.php','update.test.cjs',
    'installer.php','setup.php','setup-page.php','setup.test.cjs',
    'build.cjs','package.cjs','lab.cjs','package.test.cjs','install.test.cjs','legacy.test.cjs','smoke.test.cjs']) add('server/php/'+file)
  zip.file('work/version.json',JSON.stringify(require('./version.cjs').snapshot(read('outputs/ThinkBeyond.html'))))
  for (const file of ['catalog.cjs','mapsynth.json','materials.mjs']) add('work/models/'+file)
  for (const {file} of require('./models/catalog.cjs')()) add('work/models/generated/'+file)
  for (const file of ['assets.cjs','tests/asset-cases.cjs','tests/assets.test.cjs','tests/asset-browser.test.cjs',
      'library.cjs','community.cjs','tests/community.test.cjs','tests/community-cases.cjs','tests/work-cases.cjs','main.cjs','common.cjs','jobs.cjs','providers.cjs','store.cjs','schema.sql','migrations.cjs','tests/upgrade.test.cjs',
    'agent-catalog.cjs','teams.cjs','budget.cjs','compute.cjs','risk.cjs','downloads.cjs',
    'demo.cjs','reports.cjs','pricing.cjs','moderation.cjs','tests/moderation.test.cjs','editor.css','editor.js','README.md','admin/index.html','admin/ui.js',
    'admin/ui.css','tests/service.test.cjs','tests/browser.test.cjs','tests/providers.test.cjs']) add('server/' + file)
  for (const file of ['fixtures.cjs','budget.test.cjs','risk.test.cjs','teams.test.cjs',
    'compute.test.cjs','compute-editor.test.cjs','compute-reports.test.cjs']) add('server/tests/' + file)
  for (const name of ['weft-spec', 'weft-rules', 'weft-engine', 'weft-wasm', 'weft-rabbit', 'ambervale', 'weft-billiards', 'weft-multiplayer', 'weft-camera', 'weft-model']) {
    const dir = 'crates/' + name
    add(dir + '/Cargo.toml')
    addFiles(dir + '/src', /^[\w-]+\.(rs|glsl|vert|frag)$/)
    if (fs.existsSync(path.join(root, dir, 'tests'))) addFiles(dir + '/tests', /^[\w-]+\.rs$/)
  }
  for (const dir of ['weft-engine/src/run', 'weft-engine/src/scene', 'weft-wasm/src/bin', 'weft-wasm/src/bridge', 'weft-model/examples']) {
    addFiles('crates/' + dir, /^[\w-]+\.rs$/)
  }
  addFiles('crates/weft-camera/src', /^[\w-]+\.(glsl|frag|vert)$/)
  add('crates/weft-engine/tests/fixtures/rescue.json')
  addFiles('work/multiplayer', /^[\w.-]+\.(js|cjs|css|html|md)$/)
  addFiles('work/racing', /^[\w-]+\.(mjs|cjs|js|css|toml|html|md)$/)
  addFiles('work/racing/src', /^[\w-]+\.(rs|vert|frag)$/)
  addFiles('work/models', /^[\w.-]+\.(mjs|css|json)$/)
  addFiles('work/billiards', /^[\w.-]+\.(cjs|mjs|js|css|html|md)$/)
  addFiles('crates/weft-billiards/src', /^[\w-]+\.(vert|frag)$/)
  add('crates/weft-billiards/src/game/tests.rs')
  addFiles('work/ambervale', /^[\w.-]+\.(cjs|js|css|html|md)$/)
  add('work/standalone.cjs')
  add('work/rabbit/models.mjs')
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
  add('work/effects.test.cjs')
  add('work/mcp.test.cjs')
  add('desktop/MCP.md')
  add('docs/EFFECT-PRESETS.md')
  add('work/detail.test.cjs')
  add('work/badminton.test.cjs')
  add('work/duel.test.cjs')
  add('work/duo.test.cjs')
  add('work/spatial.test.cjs')
  addFiles('work', /^mobile(?:-[\w-]+)?\.test\.cjs$/)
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
    // pnpm chooses a store per volume. The Windows runner can extract on a
    // different drive from the checkout where dependencies were installed.
    phase = 'locate project dependency store'
    const store = execSync('pnpm store path', {cwd: root, encoding: 'utf8', stdio: 'pipe'}).trim()
    if (!path.isAbsolute(store)) throw new Error('Expected an absolute pnpm store path')
    phase = 'install locked dependencies offline'
    try {
      execSync('pnpm install --offline --frozen-lockfile --ignore-scripts',
        {cwd: temp, stdio: 'pipe', env: {...process.env, pnpm_config_store_dir: store}})
    } catch (error) {
      const code = /\bERR_PNPM_[A-Z_]+\b/.exec(String(error.stdout) + '\n' + String(error.stderr))
      throw new Error(code ? code[0] : 'pnpm install failed (exit ' + error.status + ')')
    }
    phase = 'rebuild HTML'
    execFileSync(process.execPath, ['work/build.cjs', 'outputs/ThinkBeyond.html'], {cwd: temp, stdio: 'inherit'})
    phase = 'start demo service'
    execFileSync(process.execPath, ['-e', "const a = require('./server/main.cjs').createApp({demo:true}); a.store.db.close()"],
      {cwd: temp, stdio: 'inherit'})
    phase = 'compare rebuilt pages'
    const rebuilt = fs.readFileSync(path.join(temp, 'outputs', 'ThinkBeyond.html'))
    if (!read('outputs/ThinkBeyond.html').equals(rebuilt)) throw new Error('HTML rebuild mismatch')
    for (const name of ['android/dist/index.html','desktop/src-tauri/dist/mobile.html','outputs/ThinkBeyond-Gallery.html']) {
      if (!read(name).equals(fs.readFileSync(path.join(temp, name)))) throw new Error(name + ' rebuild mismatch')
    }
    if (!read('outputs/ThinkBeyond-Key.html').equals(fs.readFileSync(path.join(temp,'outputs','ThinkBeyond-Key.html')))) throw new Error('Model preview rebuild mismatch')
    if (!read('outputs/ThinkBeyond-Fish.html').equals(fs.readFileSync(path.join(temp,'outputs','ThinkBeyond-Fish.html')))) throw new Error('Fish rebuild mismatch')
    if (!read('outputs/ThinkBeyond-Bubble.html').equals(fs.readFileSync(path.join(temp,'outputs','ThinkBeyond-Bubble.html')))) throw new Error('Bubble rebuild mismatch')
    for (const {name} of require('./standalone.cjs')) {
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
  const reason = /^(ERR_PNPM_[A-Z_]+|[\w.-]+ rebuild mismatch)$/.test(error.message) ? error.message : error.code
  if (process.env.GITHUB_ACTIONS === 'true') {
    console.error('::error title=Source archive::' + phase + (reason ? ' (' + reason + ')' : ''))
  }
  console.error('Packaging failed:', phase, error.message.slice(0, 180))
  process.exitCode = 1
})
