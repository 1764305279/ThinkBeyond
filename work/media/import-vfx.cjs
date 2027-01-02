// Rebuild the checked-in CC0 atlases from the seven public downloads listed in vfx/README.md.
// Source packages are read locally. No third-party tools or scripts from a zip are run.
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const fs = require('node:fs/promises')
const path = require('node:path')
const JSZip = require('jszip')
const sharp = require('sharp')

const downloads = path.resolve(process.argv[2] || 'outputs/vfx-import')
const out = path.join(__dirname, 'vfx')
const sources = [
  ['PixelSpark VFX', '97cae6c37dd4e20cdf054a8148fc688f5a2d740a5c1276c37c6abfe2859625d0', 24, pixelSpark],
  ['PVFX Foundry', 'edef774e62c7884117f606a52aaa4be8603bf5e4d398f7ce133cc9e824e67013', 553, foundry],
  ['Free Pixel Effects', '831566871401a9c27246a26f7a760bb9db72a140e88ff134748fb023d30ca1fe', 20, pixelPack],
  ['2D Spell Effects', '8d0c09487ab0337867e90333e9c26e455760b31414bf503bedcde94b0cddbc30', 10, spells],
  ['70 Animated 2D Game Effects', 'd55e4814d8412ddb9aaca0624e7ea2e990bfd6bd46ab46a4481b8001ce2a7191', 70, indie],
  ['Kenney Particle Pack', 'b631d4b07f7002549fdcf155f01141ad482f79f3440e4e301eed49ce5f1d8958', 80, particles],
  ['Kenney Smoke Particles', '97a1d09c66e4fd6c247c8ea87f84c0cc59caaeceae19414c995afb1616a1e1c9', 77, smoke]
]
const catalog = []
const ids = new Set()
const image = file => file.async('nodebuffer')
const sorted = files => files.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }))

async function save(id, name, tags, png, frames, cols, fps, options = { lossless: true }) {
  id = 'fx-' + id
  assert(/^[a-z0-9-]+$/.test(id) && !ids.has(id), id)
  assert(name && tags && Number.isInteger(frames) && frames > 0 && cols >= 1 && fps > 0, id)
  const webp = await sharp(png).webp(options).toBuffer()
  const { data, info } = await sharp(webp).raw().toBuffer({ resolveWithObject: true })
  const rows = Math.ceil(frames / cols)
  assert(info.channels === 4 && info.width % cols === 0 && info.height % rows === 0, id)
  assert.equal(info.width / cols, info.height / rows, id)
  let min = 255, max = 0
  for (let i = 3; i < data.length; i += 4) {
    min = Math.min(min, data[i])
    max = Math.max(max, data[i])
  }
  assert(min < 255 && max > 0, id)
  // The first and last frames can be blank. Keep a visible middle frame for static previews.
  const middle = Math.floor(frames / 2)
  const side = info.width / cols
  const left = middle % cols * side
  const top = Math.floor(middle / cols) * side
  let visible = false
  for (let y = top; y < top + side && !visible; y++) {
    for (let x = left; x < left + side; x++) {
      if (data[(y * info.width + x) * 4 + 3]) { visible = true; break }
    }
  }
  assert(visible, 'Empty middle frame: ' + id)
  await fs.writeFile(path.join(out, id + '.webp'), webp)
  ids.add(id)
  catalog.push({ id, name, tags, frames, cols, fps })
}

async function pixelSpark(zip) {
  const names = '拾取金币 治愈星光 升级光柱 护盾脉冲 眩晕星星 瞬移传送 格挡光环 暴击十字斩 冲刺残影 烈焰重斩 命中火花 弧光剑斩 脚步微尘 落地扬尘 风卷落叶 烟雾升腾 火把燃烧 水花飞溅 奥术法阵 爆炸冲击 火球迸发 寒冰碎裂 雷霆闪电 毒气云'.split(' ')
  const labels = { buffs: '增益 角色', combat: '战斗 武器 刀剑', environment: '场景 环境', magic: '魔法 技能' }
  const files = sorted(zip.file(/\/spritesheets\/.*\.png$/))
  // Each scanline strip occurs twice. Select the larger pixel grid.
  for (const [i, file] of files.filter((_, n) => n % 2 === 1).entries()) {
    const [, category, slug, frames] = file.name.match(/\/spritesheets\/(\w+)\/(\w+)_\d+x\d+_(\d+)f.png$/)
    assert(labels[category])
    await save('ps-' + slug.replaceAll('_', '-'), names[i], '像素 ' + labels[category] + ' ' + slug.replaceAll('_', ' '),
      await image(file), +frames, +frames, 10)
  }
}

async function particles(zip) {
  const names = {
    circle: '光圈', dirt: '飞尘', fire: '火焰', flame: '火苗', flare: '耀斑', light: '光束',
    magic: '魔法', muzzle: '枪口焰', scorch: '焦痕', scratch: '抓痕', slash: '刀光', smoke: '烟雾',
    spark: '火星', star: '星光', symbol: '符文', trace: '拖尾', twirl: '涡旋', window: '窗影'
  }
  for (const f of sorted(zip.file(/^PNG \(Transparent\)\/[^/]+\.png$/))) {
    const [, kind, n] = f.name.match(/\/(\w+)_(\d+).png$/)
    assert(names[kind])
    const png = await sharp(await image(f)).resize(96, 96).png().toBuffer()
    await save('kp-' + kind + '-' + n, names[kind] + ' ' + n, '粒子 静态 ' + kind, png, 1, 1, 1)
  }
}

async function smoke(zip) {
  const names = { blackSmoke: '黑烟', explosion: '爆炸雾', fart: '绿烟', flash: '闪光', whitePuff: '白烟' }
  for (const f of sorted(zip.file(/^PNG\/.+\.png$/))) {
    const [, kind, n] = f.name.match(/\/([a-zA-Z]+)(\d+).png$/)
    assert(names[kind])
    const png = await sharp(await image(f)).resize(96, 96, { fit: 'contain', background: '#0000' }).png().toBuffer()
    await save('ks-' + kind.toLowerCase() + '-' + n, names[kind] + ' ' + n, '粒子 静态 烟尘 ' + kind, png, 1, 1, 1)
  }
}

async function spells(zip) {
  const names = '幽蓝光柱 火焰剑气 烈焰法球 火焰印记 双焰交剪 烈焰吞噬 能量球 球状闪电 雨落涟漪 黑烟爆破'.split(' ')
  for (const [i, name] of names.entries()) {
    const files = sorted(zip.file(new RegExp('^fx' + (i + 1) + '_.*\\.png$')))
    const cols = Math.ceil(Math.sqrt(files.length))
    const cells = await Promise.all(files.map(async (file, n) => ({
      input: await sharp(await image(file)).resize(96, 96, { fit: 'contain', background: '#0000' }).png().toBuffer(),
      top: Math.floor(n / cols) * 96, left: n % cols * 96
    })))
    const create = { width: cols * 96, height: Math.ceil(files.length / cols) * 96, channels: 4, background: '#0000' }
    const png = await sharp({ create }).composite(cells).png().toBuffer()
    await save('spell-' + (i + 1), name, '奇幻 魔法 技能 ' + files[0].name.split('/')[0], png, files.length, cols, 24, { quality: 86 })
  }
}

async function pixelPack(zip) {
  const names = '魔法咒印 八字魔环 蓝色火焰 蓄力施法 魔法命中 烈焰鞭 火旋风 守护法阵 亮焰 武器打击 火焰 星云 漩涡 幽影 加载光圈 日灼 邪能咒 夜幕 冻结 魔法气泡'.split(' ')
  for (const [i, f] of sorted(zip.file(/_spritesheet\.png$/)).entries()) {
    const slug = f.name.split('_')[1]
    const png = await image(f)
    const { width, height } = await sharp(png).metadata()
    assert(width === height && width % 100 === 0)
    const cols = width / 100
    // Strip the empty tail, keeping pauses inside the animation.
    const alpha = await sharp(png).extractChannel('alpha').raw().toBuffer()
    let last = -1
    for (let j = 0; j < alpha.length; j++) if (alpha[j]) {
      last = Math.max(last, Math.floor(j / width / 100) * cols + Math.floor(j % width / 100))
    }
    const cropped = await sharp(png).extract({ left: 0, top: 0, width, height: Math.ceil((last + 1) / cols) * 100 }).png().toBuffer()
    await save('px-' + slug, names[i], '像素 魔法 ' + slug, cropped, last + 1, cols, 30)
  }
}

async function indie(zip) {
  const names = { explosion: '爆炸', 'muzzle flash': '枪口闪焰', projectile: '飞弹', smoke: '烟尘' }
  const n = {}
  for (const f of sorted(zip.file(/^70_Effects\/.*\.png$/))) {
    const [, kind] = f.name.match(/\/([a-z ]+)/)
    assert(names[kind])
    const num = String(n[kind] = (n[kind] || 0) + 1).padStart(2, '0')
    const grid = kind === 'explosion' && f.name.endsWith('/explosion25.png') ? 8 : 4
    const png = await sharp(await image(f)).resize(grid * 80).png().toBuffer()
    await save('indie-' + kind.replace(' ', '-') + '-' + num, names[kind] + ' ' + num,
      '战斗 枪炮 射击 ' + f.name.slice(11, -4), png, grid ** 2, grid, 20, { quality: 86 })
  }
}

// Each name corresponds to a sorted base ID in the pinned pack. Recolours are excluded.
const families = {
  ambient: ['场景 天气', '极光微颤 断线电火花 烛火 落樱 云层飘移 水晶辉光 霓虹雨 浮尘 落叶 萤火虫 雾带 热浪 提灯微光 熔岩气泡 魔力微尘 传送门 雨幕 余烬上升 沙尘暴 飘雪 孢子飘散 星光闪烁 阳光 水下光斑 墙上火炬 水面波光 瀑布'],
  arcane: ['奥术 法术 修仙', '奥术光束 奥术吟唱 奥术法球 奥术飞雨 闪烁冲刺 闪现消失 驱散 引力井 魔法阵 法力护盾 变形烟雾 召唤传送门 符文陷阱 护盾破碎 瞬移降临 时间停止'],
  bullets: ['射击 弹幕 枪炮', '首领转阶段 消弹 月牙波 菱形弹 发射光环 能量弹 擦弹火花 追踪导弹尾迹 强光束扫射 苦无 镭射蓄能 磁力牵引 针刺弹 环绕飞刃 超载光环 磁吸拾取 等离子弹 连发曳光弹 跳弹火花 圆环弹 护盾擦弹 清屏冲击 螺旋星弹 扇形散射'],
  cards: ['卡牌 桌游', '卡牌燃尽 卡牌诅咒 卡牌放逐 抽卡 闪卡流光 卡牌悬浮 锁链封牌 撕开卡包 出牌重击 卡牌锻造 金币喷泉 骰子闪光 能量补充 大奖爆发 倍率奖励 遗物触发 盾牌格挡 洗牌旋涡 羁绊连线 回合开始'],
  crafting: ['制作 采集 模拟经营', '炼金气泡 营火飞星 砂锅慢炖 制作完成 制作失败 收割庄稼 挖掘泥土 浮标入水 锻造火花 采矿碎片 淬火蒸汽 镰刀割草 伐木碎屑 浇水'],
  emotes: ['表情 角色', '警觉叹号 青筋暴起 洒彩纸 晕眩旋涡 恐惧骷髅 愁云 开心闪光 心碎 爱心 灵感灯泡 音符 疑问 震惊 睡眠符号 汗滴 思考'],
  explosions: ['爆炸 枪炮', '奥术爆破 油桶爆炸 巨型爆炸 集束炸弹 烈焰新星 烟花 冰霜爆破 圣光爆破 内爆 雷电爆破 暗影爆破 破片爆炸 小型爆炸 毒气爆破'],
  fire: ['火焰 魔法 技能', '篝火 火焰吐息 烈焰施法 火焰冲刺 火柱 火龙卷 火墙 火球撞击 火环 喷火器 地火 焚烧 熔岩喷发 陨石坠落 凤凰爆发 火焰附魔'],
  hazards: ['陷阱 机关', '酸池气泡 警报灯 箭孔发射 捕兽夹 巨石滚尘 地砖坍塌 诅咒地板 带电地板 爆炸引线 钟乳石坠落 喷火口 寒气喷口 冰面反光 激光绊线 熔岩喷泉 摆锤 毒镖 毒气喷口 压力踏板 锯刃火花 地刺 蒸汽泄漏 沥青气泡 荆棘夹击'],
  holy: ['神圣 治疗 法术', '圣盾结界 天使羽毛 天使之翼 光壁格挡 祝福光柱 净化波 圣地 神圣光束 圣盾破裂 光环冠冕 治愈法阵 治愈之雨 圣光施法 圣光治疗 神圣新星 神罚 圣剑天降 治愈光球 圣骑光环 祈祷微光 净化 辉光迸发 恢复光环 死而复生 复苏光柱 圣钟 圣域 泡泡盾 连锁神罚 灵魂修复 圣光附魔'],
  ice: ['冰霜 技能', '暴风雪 冰晶环 冰封 寒霜铠甲 冰霜吐息 寒霜新星 冻土 冰枪爆裂 冰系施法 冰晶破碎 冰刺 冰墙 冰锥雨 雪球命中 冰霜附魔'],
  impacts: ['命中 战斗 格斗', '破甲碎片 格挡 鲜血飞溅 兵刃相击 反击 砸地陨坑 暴击 消亡烟雾 元素抵抗 触地反弹 地面重击 破防碎裂 重拳冲击 命中闪光 击倒 击飞 魔法打击 金属碰撞 招架 完美招架 拳击 碎石 环形冲击 黏液飞溅 硬直闪光 撞墙反弹 木屑纷飞'],
  lightning: ['雷电 法术 修仙', '电弧放电 球状雷电 连锁闪电 电磁冲击 雷电施法 闪电冲刺 落雷 雷鞭 充能光环 静电爆发 风暴领域 雷云 霹雳 雷步拖尾 雷电附魔'],
  melee: ['近战 武器 刀剑', '巨斧挥砍 背刺闪光 剑气斩 匕首斩 双爪撕裂 疾风连击 巨剑横扫 升龙冲击波 重锤砸击 重劈 居合收刀弧光 回旋踢 骑枪冲锋 掌击 剑柄击晕 拔刀斩 细剑连刺 镰刀收割 暗影爪击 盾击 长枪突刺 回旋斩 长剑连击 上勾拳 武器蓄力 长鞭 旋风斩 交叉斩'],
  movement: ['移动 跑酷', '空中冲刺 翻滚闪避 二段跳 脚步扬尘 钩索收紧 滑铲尾迹 击退拖尾 攀边扬尘 急刹扬尘 速度线 超级跳 游泳水泡 蹬墙跳 滑墙火花 跳水 入水波纹'],
  nature: ['自然 法术', '喷吐酸液 酸液飞溅 树皮护盾 花开治愈 抛石 地刺突起 精灵微光 地裂 治愈之泉 草药敷治 飞叶风暴 莲花绽放 泥浆飞溅 自然施法 毒雾 花粉飘散 流沙 复苏藤蔓 落石 孢子爆发 萌芽 荆棘墙 藤蔓缠绕 剧毒附魔'],
  projectiles: ['弹道 飞行 远程', '酸球飞行 酸球命中 奥术弹飞行 奥术弹命中 飞箭 箭矢命中 骨矛飞行 骨矛命中 飞行火球 火球命中 圣枪飞行 圣枪命中 冰晶碎片 冰片飞行 冰片命中 闪电弹飞行 闪电弹命中 魔法飞弹 淬毒飞镖 暗影弹飞行 暗影弹命中 手里剑飞行 手里剑命中 尖刺弹飞行 尖刺弹命中 水弹飞行 水弹命中'],
  scifi: ['科幻 激光 枪炮', '加力尾焰 子弹击中 曳光弹 隐身微光 冷冻力场 入侵光环 数据上传 无人机推进器 电磁脉冲 能量护盾 引力脉冲 全息干扰 离子炮 激光束 激光命中 光剑斩 机甲爆炸 导弹锁定 枪口火焰 纳米蜂群 轨道打击 等离子飞弹 等离子命中 轨道炮 反应堆熔毁 火箭尾焰 扫描光波 护盾受击 霰弹枪开火 传送光束 牵引光束 双管炮塔 跃迁'],
  shadow: ['暗影 法术', '血色新星 血刃斩 碎骨 骨刺爆发 绯红雾 诅咒 暗雾 末日印记 幽魂 鬼手破土 咒印 亡灵召唤阵 暗影箭 暗影爆发 暗影施法 暗影尖刺 暗影步 暗影触须 灵魂吸取 灵魂收割 幽灵锁链 虚空内爆 虚空裂隙 虚空附魔'],
  smoke: ['烟尘 场景', '飘灰 篝火烟柱 烟囱冒烟 冲刺扬尘 灰尘团 排气尾烟 火药烟雾 着陆扬尘 油烟 烟雾弹 烟幕 烟灰迸发 蒸汽爆发 蒸汽喷口'],
  status: ['状态 增益 减益', '狂暴 流血 祝福 燃烧光环 魅惑之心 混乱 带电 强化护甲 寒冷 加速 无敌闪光 吸血球 法力恢复 石化 中毒 强化光环 反射屏障 环绕护盾 沉默 沉睡 减速 浸湿 隐身斗篷 眩晕星 目标标记 嘲讽光环'],
  summons: ['召唤 伙伴', '战旗光环 机关部署 元素核心 精灵伙伴 魔宠现身 石像组装 仆从消散 亡灵复苏 宠物爱心 裂隙召唤 符文锚点 哨戒无人机 暗影分身 神龛激活 灵魂连接 灵火环绕 灵狼突袭 火焰图腾 治疗图腾 风暴图腾'],
  telegraphs: ['预警 战斗', '圆形范围 圆形预警 扇形预警 十字预警 直线预警 环形范围 攻击闪光 首领咆哮 危险叹号 狂怒爆发 地裂预警 激光瞄准 锁定准星 陨石阴影 必杀闪环 破防预警'],
  ui: ['界面 任务 奖励', '成就闪光 增益箭头 确认按钮 卡牌揭晓 检查点点亮 宝箱开启 点击波纹 拾取金币闪光 连击闪光 危险暗角 减益箭头 清除减益 拾取宝石 防御破碎 治疗加号 拾取爱心 生命恢复 交互提示 拾取钥匙 等级提升 解锁 战利品光柱 拾取法力 法力恢复闪光 通知提示 饮用药水 任务完成 晋级皇冠 重生微光 复活爱心 获得护盾 技能就绪 装备入槽 拾取星星 目标锁定 宝藏闪光 路标信标 吸收经验球'],
  water: ['水系 魔法', '气泡破裂 水泡盾 水滴飞溅 霜雾喷射 治疗波 涟漪 潮汐浪 水系施法 喷泉 水柱喷射 水牢 水花 水鞭 漩涡水流'],
  wind: ['风系 魔法', '气流爆发 秋风 旋风升空 狂风隧道 花瓣阵风 冲击锥 音爆 龙卷风 上升气流 真空吸引 旋风 风刃 疾风 风斩波']
}

async function foundry(zip) {
  const { effects, version } = JSON.parse(await zip.file('pack.json').async('text'))
  assert.equal(version, '1.5.0')
  for (const [category, [labels, names]] of Object.entries(families)) {
    const group = effects.filter(e => e.category === category)
    const titles = names.split(' ')
    assert.equal(group.length, titles.length, category)
    for (const [i, e] of group.entries()) {
      const { sheet, manifest } = e.artifacts.strict.grid
      const { frames } = JSON.parse(await zip.file(manifest).async('text'))
      const { data, info } = await sharp(await image(zip.file(sheet))).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
      const [w, h] = e.size
      const side = Math.max(w, h)
      const cols = Math.ceil(Math.sqrt(frames.length))
      const rows = Math.ceil(frames.length / cols)
      const raw = { width: side * cols, height: side * rows, channels: 4 }
      const pixels = Buffer.alloc(raw.width * raw.height * 4)
      // Copy the original rectangles into centred, square cells before any resizing.
      let ms = 0
      for (const [n, f] of frames.entries()) {
        const { x, y, width, height } = f.sheet
        assert(w === width && h === height && x + w <= info.width && y + h <= info.height)
        const left = n % cols * side + Math.floor((side - w) / 2)
        const top = Math.floor(n / cols) * side + Math.floor((side - h) / 2)
        for (let row = 0; row < h; row++) {
          const from = ((y + row) * info.width + x) * 4
          pixels.set(data.subarray(from, from + w * 4), ((top + row) * raw.width + left) * 4)
        }
        ms += f.duration.numerator_ms / f.duration.denominator
      }
      const png = await sharp(pixels, { raw }).resize({
        width: Math.min(side, 96) * cols, height: Math.min(side, 96) * rows, kernel: 'nearest'
      }).png().toBuffer()
      const tags = ['像素', labels, ...e.tags, e.id.replace(/[-/]/g, ' ')].join(' ')
      await save('pv-' + e.id.replace('/', '-'), titles[i], tags, png, frames.length, cols, Math.round(frames.length * 1000 / ms))
    }
  }
}

async function main() {
  const files = new Map()
  for (const filename of await fs.readdir(downloads)) {
    if (!/\.zip$/i.test(filename)) continue
    const hash = createHash('sha256').update(await fs.readFile(path.join(downloads, filename))).digest('hex')
    files.set(hash, filename)
  }
  for (const [pack, hash] of sources) assert(files.has(hash), 'Missing or changed package: ' + pack)
  await fs.mkdir(out, { recursive: true })
  for (const [pack, hash, count, convert] of sources) {
    const start = catalog.length
    await convert(await JSZip.loadAsync(await fs.readFile(path.join(downloads, files.get(hash)))))
    assert.equal(catalog.length - start, count, pack)
    for (const effect of catalog.slice(start)) effect.pack = pack
    console.log(pack, count)
  }
  await fs.writeFile(path.join(out, 'catalog.json'), JSON.stringify(catalog, null, 2) + '\n')
}
main().catch(err => { console.error(err); process.exitCode = 1 })
