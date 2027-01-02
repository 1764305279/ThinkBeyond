import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdir, readFile, readdir, writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {build} from 'esbuild'
import sharp from 'sharp'
import JSZip from 'jszip'
import {kaykitSets,kaykitTags} from './motions/kaykit.mjs'
import launchBrowser from '../browser.cjs'

const root = fileURLToPath(new URL('./motions/', import.meta.url))
const cache = fileURLToPath(new URL('../../outputs/motion-src/', import.meta.url))
const hash = b => createHash('sha256').update(b).digest('hex')
const gameShip = 'https://raw.githubusercontent.com/johnisking/free-3d-game-animations/91cb9c205d4790f8d184bb271bcd97d29b7a78ff/'
const kay = 'https://raw.githubusercontent.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0/672074b73ba276876a19e8816ecdc5241817ab47/'
const oga = 'https://opengameart.org/sites/default/files/'
const sources = [
  ['humanoid','木偶','193fafe9128df66309b72e6cda1c585876497317f4ba8556f560f27c127eae88'],
  ['dog','猎犬','c582e19894dc52f24355bf72d48341652ef67cd38cfe3306ca790f80bb972b8e'],
  ['dragon','飞龙','11cce0c6d0210b7d13c4249d768ac58a1153cbfc2d00553070eb7f37536ea84b'],
  ['bird','飞鸟','a57a7871478e9dc2660f44f025c6c68539af83b3ff4d1f5cbfc3dca50db86313'],
  ['fish','游鱼','7b8b881ec17eee0b52d2e32df3e63fb4cb4e8db4ce111a2578c9a4c2291ab7cb'],
  ['snake','灵蛇','20e4b1062beb48c238059b94162fe3de3bc649824f5f0c206632a868c8f131d1'],
  ['spider','蜘蛛','d0e0bb5b4e52521828eb273510fd125a52fcff9b029080336568f87fc53a9192']
].map(([key,label,digest]) => {
  const file = key+'_all_motions.glb'
  return {key,label,digest,file,url:gameShip+(key==='humanoid'?'':'creatures/')+file,pack:'GameShipKit'}
})
sources.push(
  {key:'knight', label:'骑士', pack:'KayKit Adventurers', file:'Knight.glb',
    url:kay+'addons/kaykit_character_pack_adventures/Characters/gltf/Knight.glb',
    digest:'60428e3abc09ba83e595d256e3af8c5c976b46cdae599f0802fc82b4a3445168'},
  {key:'ual', label:'人偶', pack:'Quaternius UAL', file:'ual.zip',
    url:oga+'universal_animation_librarystandard.zip',
    digest:'18ff1a7215f4852b320203e8aaf02a1578b5c8eef9027fbaedfcedc7b85a3ac2'},
  {key:'ual2', label:'人偶', pack:'Quaternius UAL 2', file:'ual_2.zip',
    url:oga+'universal_animation_library_2standard.zip',
    digest:'ec0e40d6d78fe9aaad59e322f40865a8675c22f0745e291622e54520391a9217'}
)

const action = {
  walk:'行走', run:'奔跑', jog:'慢跑', sneak:'潜行', march:'齐步走', strut:'昂首阔步', tired:'疲惫行走', zombie:'僵尸步',
  idle:'待机', guard:'戒备', crouch:'蹲伏', jump:'跳跃', punch:'出拳', kick:'踢腿', slash:'挥剑', smash:'重劈', cast:'施法',
  throw:'投掷', block:'格挡', dodge:'闪避', hit:'受击', knockdown:'倒地', dizzy:'眩晕', wave:'挥手', cheer:'欢呼',
  bow:'鞠躬', pickup:'拾取', dance:'跳舞', roll:'翻滚', slide:'滑铲', fall:'下落', hang:'悬挂', shimmy:'悬挂横移',
  climbup:'攀爬', combo:'连斩', thrust:'突刺', spin:'回旋斩', pistol:'手枪射击', rifle:'步枪射击', bowshot:'弓箭射击',
  wag:'摇尾', look:'张望', fly:'飞行', glide:'滑翔', roar:'咆哮', swipe:'爪击', flap:'振翅', peck:'啄食',
  swim:'游动', fast:'疾游', turn:'转身', bite:'撕咬', slither:'游走', rise:'起身', strike:'突袭', attack:'攻击'
}
// These names follow the pinned source clip order, also recorded in the catalog.
const names = {
  knight:('单手下劈 单手斜斩 单手横斩 单手突刺 单手瞄准 单手装弹 单手射击 单手连射 双手下劈 双手挥斩 双手回旋斩 双手连续回旋斩 双手突刺 双手持武器待机 双手瞄准 双手装弹 双手射击 双手连射 '+
    '格挡 反击 格挡受击 持续防御 欢呼 阵亡甲 阵亡定格甲 阵亡乙 阵亡定格乙 后闪 前闪 左闪 右闪 双持下劈 双持挥斩 双持突刺 受击甲 受击乙 待机 互动 '+
    '远跳 短跳 腾空 落地 起跳 躺下 躺卧 躺卧定格 翻身站起 拾取 奔跑甲 奔跑乙 向左侧跑 向右侧跑 坐上椅子 椅上待机 坐椅定格 离开椅子 席地坐下 席地待机 坐地定格 起立 '+
    '蓄力施法 抬手施法 法术发射 持续施法 投掷 徒手待机 踢腿 出拳甲 出拳乙 徒手定格 使用道具 行走甲 行走乙 后退 行走丙').split(' '),
  ual:('蹲行 蹲伏待机 跳舞 阵亡 驾驶 单膝修理 胸部受击 头部受击 待机 交谈 举火把 互动 向前慢跑 落地 腾空 起跳 桌上拾取 手枪向下瞄准 手枪平瞄 手枪向上瞄准 手枪待机 手枪装弹 手枪射击 '+
    '交叉拳 拳击准备 刺拳 推动 翻滚 翻滚位移 坐下 起立 坐姿待机 坐姿交谈 施法准备 施法收势 施法待机 法术发射 冲刺 向前游泳 踩水 挥剑 挥剑位移 持剑待机 正式步行 行走').split(' '),
  ual2:('开宝箱 攀上一米 使用物品 收割 播种 浇水 击退 击退位移 抱臂待机 提灯待机 摇头 扶栏呼喊 倚栏待机 破盾 持盾待机 接电话 躺卧起身 勾拳 勾拳收势 忍者腾空 忍者落地 忍者起跳 过肩投掷 '+
    '举盾冲刺 盾击 滑铲收势 滑铲 滑铲起势 持剑格挡 持剑突进 剑击甲 剑击甲收势 剑击乙 剑击乙收势 剑击丙 连续剑击 砍树 搬运行走 点头 僵尸待机 僵尸抓挠 僵尸行走').split(' ')
}

for (const {source,titles} of kaykitSets) {
  sources.push(source)
  names[source.key]=titles
}

async function input(source) {
  const path = join(cache,source.file)
  let data
  try { data = await readFile(path) } catch (error) {
    if (error.code !== 'ENOENT' || !process.argv.includes('--download')) throw error
    const result = await fetch(source.url)
    assert(result.ok, source.file + ' HTTP ' + result.status)
    data = Buffer.from(await result.arrayBuffer())
    assert.equal(hash(data), source.digest)
    await writeFile(path,data)
  }
  assert.equal(hash(data),source.digest,source.file)
  if (source.file.endsWith('.zip')) {
    const zip = await JSZip.loadAsync(data,{checkCRC32:true})
    const files = zip.file(/Standard\.glb$/)
    assert.equal(files.length,1)
    source.member = files[0].name
    return files[0].async('nodebuffer')
  }
  return data
}

async function run() {
  await mkdir(cache,{recursive:true})
  const bundle = await build({entryPoints:[join(root,'prepare.mjs')],globalName:'baker',bundle:true,write:false})
  const browser = await launchBrowser()
  const onlyKaykit = process.argv.includes('--kaykit')
  const catalog = onlyKaykit ? JSON.parse(await readFile(join(root,'catalog.json'))).filter(c=>!c.id.startsWith('motion-kay-')) : []
  const inventory = onlyKaykit ? JSON.parse(await readFile(join(root,'sources.json'))).filter(s=>!s.key.startsWith('kay-')) : []
  try {
    for (const source of sources) {
      const {key,label,pack} = source
      if (onlyKaykit && !key.startsWith('kay-')) continue
      const raw = await input(source)
      const page = await browser.newPage()
      await page.context().setOffline(true)
      await page.addScriptTag({content:bundle.outputFiles[0].text})
      const {binary,clips,poses,stats} = await page.evaluate(([data,key]) => baker.prepare(data,key),[raw.toString('base64'),key])
      const glb = 'motion-'+key+'-v1.glb', bytes = Buffer.from(binary,'base64')
      await writeFile(join(root,glb), bytes)
      inventory.push({...source,license:'CC0-1.0',glb,bytes:bytes.length,sha256:hash(bytes),...stats,clips:clips.length})
      if (names[key]) assert.equal(clips.length,names[key].length)
      for (const [index,clip] of clips.entries()) {
        const slug = clip.toLowerCase().replace(/_/g,'-').replace(/-loop$/,'')
        const id = 'motion-'+key+'-'+slug, title = names[key]?.[index] || action[slug]
        assert(title && /^[a-z0-9-]+$/.test(id),clip)
        const {frames,cols,fps,png} = await page.evaluate(i => baker.preview(i),index)
        const atlas = await sharp(Buffer.from(png,'base64')).resize(cols*112).webp({quality:76,alphaQuality:85,effort:4}).toBuffer()
        await writeFile(join(root,id+'.webp'),atlas)
        const group = names[key] || key==='humanoid' ? '人形 角色' : '动物 生物'
        const tags = [group,source.tags,key.startsWith('kay-') && kaykitTags(clip),clip.replace(/[-_]/g,' '),/剑|斩|刺|劈|格挡|瞄|射|枪|盾|击|拳|踢|反击|攻击/.test(title)?'战斗 武器':'',
          /跑|行|跳|走|闪|冲|攀|翻|游|飞/.test(title)?'移动':'',/施法|法术/.test(title)?'技能 魔法':''].filter(Boolean).join(' ')
        catalog.push({id,name:label+' · '+title,pack,tags,frames,cols,fps,glb,clip,
          ...(frames>1 && poses.includes(clip) ? {pose:true} : {})})
      }
      await page.close()
      console.log(key, clips.length, 'clips', bytes.length, 'GLB bytes')
    }
  } finally { await browser.close() }
  await writeFile(join(root,'catalog.json'),JSON.stringify(catalog,null,2)+'\n')
  await writeFile(join(root,'sources.json'),JSON.stringify(inventory,null,2)+'\n')
}

async function verify() {
  const inventory = JSON.parse(await readFile(join(root,'sources.json')))
  const catalog = JSON.parse(await readFile(join(root,'catalog.json')))
  assert.equal(inventory.length,sources.length)
  assert.equal(new Set(catalog.map(x=>x.id)).size,catalog.length)
  const files = await readdir(root)
  assert.deepEqual(files.filter(f=>f.endsWith('.glb')).sort(), inventory.map(s=>s.glb).sort())
  assert.deepEqual(files.filter(f=>f.endsWith('.webp')).sort(), catalog.map(c=>c.id+'.webp').sort())
  const kaykit = catalog.filter(c=>c.id.startsWith('motion-kay-'))
  for (const [rig,count] of [['m',132],['l',29]]) {
    const clips=kaykit.filter(c=>c.id.startsWith('motion-kay-'+rig+'-'))
    assert.equal(clips.length,count)
    assert.equal(new Set(clips.map(c=>c.clip)).size,count)
    assert.equal(clips.filter(c=>c.clip==='T-Pose' && c.frames===1).length,1)
  }
  assert.equal(kaykit.filter(c=>c.frames>1).length,153)
  assert.deepEqual(catalog.filter(c=>c.pose).map(c=>c.clip),
    ['Pistol_Aim_Down','Pistol_Aim_Neutral','Pistol_Aim_Up'])
  let total=0
  for (const [i,{glb,digest,sha256,bytes,clips}] of inventory.entries()) {
    const file = await readFile(join(root,glb))
    assert.equal(digest,sources[i].digest)
    for (const field of ['key', 'url', 'file', 'pack']) assert.equal(inventory[i][field],sources[i][field])
    assert.equal(inventory[i].license,'CC0-1.0')
    assert.equal(glb,'motion-'+sources[i].key+'-v1.glb')
    assert.equal(file.toString('ascii',0,4),'glTF')
    assert.equal(file.readUInt32LE(4),2)
    assert.equal(file.readUInt32LE(8),file.length)
    assert.equal(hash(file),sha256)
    assert.equal(file.length,bytes)
    const model = JSON.parse(file.toString('utf8',20,20+file.readUInt32LE(12)))
    assert.equal(model.buffers.length,1)
    assert(!model.buffers[0].uri && !model.images?.some(image=>image.uri),glb+' external reference')
    assert(model.skins?.length && model.meshes?.length,glb+' missing rig or mesh')
    assert.equal(model.animations.length,clips)
    assert.deepEqual(model.animations.map(a=>a.name),catalog.filter(c=>c.glb===glb).map(c=>c.clip))
  }
  for (const {id,frames,cols,glb,pack,fps} of catalog) {
    assert(inventory.some(s=>s.glb===glb && s.pack===pack))
    assert(/^motion-[a-z0-9-]+$/.test(id) && id.length<=64,id)
    assert(Number.isInteger(frames) && frames>0 && frames<=16 && cols===Math.min(4,frames),id+' grid')
    assert(Number.isInteger(fps) && fps>0 && fps<=30,id+' fps')
    const file=await readFile(join(root,id+'.webp'))
    total+=file.length
    const {data,info} = await sharp(file).ensureAlpha().raw().toBuffer({resolveWithObject:true})
    assert.equal(info.width,112*cols)
    assert.equal(info.height,112*Math.ceil(frames/cols))
    const hits = Array(frames).fill(0)
    for (let y=0; y<info.height; y++) for (let x=0; x<info.width; x++) {
      if (data[(y*info.width+x)*4+3]<64) continue
      assert(x%112>0 && x%112<111 && y%112>0 && y%112<111, id+' clipped')
      const frame = Math.floor(y/112)*cols+Math.floor(x/112)
      assert(frame < frames,id+' unexpected frame')
      hits[frame]++
    }
    assert(hits.length===frames && hits.every(n=>n>15),id+' blank frames')
  }
  console.log('Verified',catalog.length,'clips,',inventory.length,'GLBs,',total,'WebP bytes')
}

if (!process.argv.includes('--verify')) await run()
await verify()
