'use strict'
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const {execFileSync} = require('node:child_process')
const Zip = require('jszip')

const root = path.resolve(__dirname, '..')
const read = file => fs.readFileSync(path.join(root, file))
const zip = new Zip()

// Package source inputs, never local databases, browser state or exported gifts.
function add(file) {
  const source = read(file)
  if (/\.(js|cjs|py|rs|md|html|css|toml|yaml|json)$/.test(file) &&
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
    'README.md', 'CONTRIBUTING.md', 'AGENTS.md', '.gitignore', '.gitattributes',
    'docs/PLATFORM-COMMUNITY-PLAN.md',
    'docs/EFFECT-PRESETS.md', 'docs/4399-GAME-PLAN.md',
    'docs/AI-LIVE-PREVIEW-PLAN.md',
    'docs/studio/ai-live-preview.svg',
    'docs/ENGINE-IMPROVEMENT-PLAN.md',
    'docs/MULTI-AGENT-ORCHESTRATION-PLAN.md',
    'docs/archive/ENGINE-BASELINE.md', 'docs/AI-ENGINE-PLAN.md', 'docs/3D-ENGINE-PLAN.md',
    'work/models/build.mjs', 'work/models/catalog.json', 'work/model.test.cjs',
    'docs/ADMIN-UPGRADE-PLAN.md','docs/archive/MODEL-PRICING.md','docs/model-cost.html',
    'docs/GUIDED-CREATION-PLAN.md','docs/MOBILE-PLATFORM-PLAN.md','docs/PLAN-STATUS.md','docs/PLATFORM-DISTRIBUTION.md',
    'docs/STUDIO-UI-PLAN.md','docs/studio/forest.svg','docs/studio/scene.svg',
    'Cargo.toml', 'Cargo.lock', 'package.json', 'pnpm-lock.yaml',
    'desktop/README.md', 'desktop/src-tauri/Cargo.toml', 'desktop/src-tauri/build.rs',
    'desktop/src-tauri/src/updates.rs', 'desktop/src-tauri/src/main.rs', 'desktop/src-tauri/src/project.rs', 'desktop/src-tauri/src/publication.rs',
    'desktop/src-tauri/tauri.conf.json',
    'desktop/MCP.md', 'work/mcp-config.cjs', 'work/mcp.test.cjs',
    'desktop/src-tauri/capabilities/default.json',
    'work/version.cjs', 'work/team.test.cjs', 'work/desktop.cjs', 'work/desktop.test.cjs', 'work/README.md', 'work/build.cjs', 'work/browser.cjs', 'work/board.cjs',
    'work/book.cjs', 'work/studio.test.cjs', 'work/check.cjs', 'work/edge.cjs', 'work/layout.cjs',
    'work/offline-games.test.cjs', 'work/wasm.test.cjs', 'work/production.test.cjs', 'work/effects.test.cjs', 'work/platform.test.cjs', 'work/fish.test.cjs', 'work/bubble.test.cjs', 'work/arcade.test.cjs', 'work/covers.cjs', 'work/package.cjs', 'work/normalize.py', 'work/proof.py'
  ]
  for (const file of files) add(file)
  addFiles('desktop/src-tauri/src/mcp', /^[\w-]+\.rs$/)
  for (const file of ['README.md','core.php','agents.php','agents.test.cjs','accounts.php','mail.php','mail.test.cjs','models.php','reviews.php','reports.php',
    'jobs.php','schema.sql','install.php','init.php','start.php','public/index.php','bootstrap.php',
    'community.php','community.test.cjs','github.php','updates.php','scheduled.php','update.test.cjs','download.php','downloads.php','downloads.test.cjs',
    'installer.php','setup.php','setup-page.php','setup.test.cjs',
    'build.cjs','package.cjs','lab.cjs','agents.test.cjs','package.test.cjs','install.test.cjs','smoke.test.cjs']) add('server/php/'+file)
  add('crates/weft-wasm/src/bin/thinkbeyond-rules.rs')
  add('crates/weft-wasm/src/bridge/playtest.rs')
  zip.file('work/version.json',JSON.stringify(require('./version.cjs').snapshot(read('outputs/ThinkBeyond.html'))))
  for (const {file} of require('./models/catalog.json')) add('work/models/generated/'+file)
  for (const file of ['library.cjs','community.cjs','tests/community.test.cjs','tests/community-cases.cjs','main.cjs','common.cjs','jobs.cjs','providers.cjs','store.cjs','budget.cjs','risk.cjs','tests/budget.test.cjs','tests/risk.test.cjs','tests/fixtures.cjs','agent-catalog.cjs','teams.cjs','tests/teams.test.cjs','schema.sql','migrations.cjs','tests/upgrade.test.cjs',
    'demo.cjs','reports.cjs','pricing.cjs','moderation.cjs','tests/moderation.test.cjs','downloads.cjs','editor.css','editor.js','README.md','admin/index.html','admin/ui.js',
    'admin/ui.css','tests/service.test.cjs','tests/browser.test.cjs','tests/providers.test.cjs']) add('server/' + file)
  for (const name of ['weft-spec', 'weft-rules', 'weft-engine', 'weft-wasm', 'weft-rabbit']) {
    const dir = 'crates/' + name
    add(dir + '/Cargo.toml')
    addFiles(dir + '/src', /^[\w-]+\.rs$/)
    if (fs.existsSync(path.join(root, dir, 'tests'))) addFiles(dir + '/tests', /^[\w-]+\.rs$/)
  }
  add('work/standalone.cjs')
  add('work/rabbit/models.mjs')
  add('work/rabbit/catalog.json')
  add('outputs/' + require('./rabbit/catalog.json').file)
  add('work/wardrobe/tests/store.test.cjs')
  for (const game of require('./standalone.cjs')) {
    add('work/' + game.cover)
    addFiles('work/' + game.dir, /^(?!START\.md$)[\w.-]+\.(js|cjs|css|html|md)$/)
    if (game.threeFiles) {
      const {lib, license} = game.threeFiles()
      const vendor = 'work/' + game.dir + '/vendor/'
      zip.file(vendor + 'three.cjs', fs.readFileSync(lib))
      zip.file(vendor + 'LICENSE', fs.readFileSync(license))
    }
  }
  add('crates/weft-engine/src/run/replay.rs')
  add('crates/weft-engine/src/scene/behavior.rs')
  add('crates/weft-engine/tests/fixtures/rescue.json')
  addFiles('work/src', /^[\w-]+\.(js|cjs|css|html|md)$/)
  add('work/shrine/eci.json')
  addFiles('work/art', /^(hero|neon|sea|sky|wood|hellas|modern|palace|ink|orbit|egypt|aurora|gothic|classic-(snake|bricks|memory|mole|fish))\.webp$/)
  add('work/art/ThinkBeyond.svg')
  addFiles('work/clients', /^[\w-]+\.(js|css|html)$/)
  for (const file of ['android/AndroidManifest.xml','android/MainActivity.java','docs/CLIENTS.md','work/build-clients.cjs','work/android.cjs','work/test-clients.cjs','work/client-roles.test.cjs','work/portrait.test.cjs']) add(file)
  add('work/player.test.cjs')
  add('work/startup.test.cjs')
  add('work/playtest.test.cjs')
  add('work/badminton.test.cjs')
  add('work/duel.test.cjs')
  add('work/spatial.test.cjs')
  add('work/workshop.test.cjs')
  addFiles('work', /^mobile(?:-[\w-]+)?\.test\.cjs$/)
  add('work/scene-editor.test.cjs')
  add('work/modeling.test.cjs')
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
  return zip.generateAsync({type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: {level: 6}})
}

async function verify(data) {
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
    // Rebuild with the documented explicit path in a clean directory, including the standalone fish game.
    execFileSync(process.execPath, ['work/build.cjs', 'outputs/ThinkBeyond.html'], {cwd: temp, stdio: 'inherit'})
    execFileSync(process.execPath, ['-e', "const a = require('./server/main.cjs').createApp({demo:true}); a.store.db.close()"],
      {cwd: temp, stdio: 'inherit'})
    const rebuilt = fs.readFileSync(path.join(temp, 'outputs', 'ThinkBeyond.html'))
    if (!read('outputs/ThinkBeyond.html').equals(rebuilt)) throw new Error('HTML rebuild mismatch')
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
  fs.writeFileSync(path.join(root, 'outputs', 'ThinkBeyond-Source.zip'), data)
})().catch(error => {
  console.error('Packaging failed:', error.message.slice(0, 180))
  process.exitCode = 1
})
