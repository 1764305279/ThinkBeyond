// Kay Lousberg • Character Animations 1.1. Only the 14 free GLB sets.
// The pinned clip order determines the Chinese title. General keeps one
// reference T-pose for each rig. The other twelve copies are omitted.
const base = 'https://raw.githubusercontent.com/GeorgeQLe/assets-kaykit-3d-characters/af08a62d3669370ec4636ae6314b38cdcd5dd759/assets/kaykit/character-animations-1.1/Animations/gltf/'
const sets = [
  ['Medium','General','通用','5f725c0f745f36078c7238968cd5c04843cbc6260689eb6e7f5e2bbd7ffdd7ad',
    '阵亡甲 阵亡定格甲 阵亡乙 阵亡定格乙 受击甲 受击乙 待机甲 待机乙 互动 拾取 空中登场 地面登场 标准T姿势 投掷 使用道具'],
  ['Medium','MovementBasic','基础移动','11422afd50abf7e8c92ea107e2e0bc94abd38023d6d15f55ad580347efbfa29e',
    '远跳 短跳 腾空 落地 起跳 奔跑甲 奔跑乙 行走甲 行走乙 行走丙'],
  ['Medium','MovementAdvanced','进阶移动','8b2317cf81e3f24149e4b791c27e1932bebd46cd378ed962e7d27d642fad8c56',
    '匍匐爬行 蹲伏 后闪 前闪 左闪 右闪 持弓奔跑 持枪奔跑 向左侧跑 向右侧跑 潜行 后退'],
  ['Medium','CombatMelee','近战','c55e6ec1c79e83ae21d46fe1cd921c1b64be8b9a524a24517e51c6ba99231459',
    '单手下劈 单手跳劈 单手斜斩 单手横斩 单手突刺 双手下劈 双手挥斩 双手回旋斩 双手连续回旋斩 双手突刺 双手持武器待机 格挡 反击 格挡受击 持续防御 双持下劈 双持挥斩 双持突刺 徒手踢腿 徒手出拳 徒手待机'],
  ['Medium','CombatRanged','远程','7fef1fc0e7b0feafd34b8e12d23f514c8c1f9d068047a691b854b56f1774dff5',
    '单手瞄准 单手装弹 单手射击 单手连射 双手瞄准 双手装弹 双手射击 双手连射 持弓瞄准 拉弓 向上拉弓 持弓待机 放箭 向上放箭 抬手施法 法术发射 施法 持续施法 召唤'],
  ['Medium','Simulation','生活','ab6ffeed40c8281dd0ce0506534eadf7385151f1c266643a10fa2a0f0a7ba3b1',
    '欢呼 躺下 躺卧 起身 俯卧撑 坐上椅子 椅上待机 离开椅子 席地坐下 席地待机 坐地起身 仰卧起坐 挥手'],
  ['Medium','Special','特殊','74047dd2178fbed388656051664158e921b7bfc613abb119860aeb7b646bd640',
    '中型变身（实验） 骷髅倒地苏醒 骷髅倒地苏醒长版 骷髅站立苏醒 骷髅阵亡 骷髅阵亡定格 骷髅阵亡复活 骷髅待机 骷髅休眠倒地定格 骷髅休眠站立定格 骷髅出土 骷髅嘲讽 骷髅嘲讽长版 骷髅行走'],
  ['Medium','Tools','工具','e3b62dc122c5073373376a846e354137add2088ddcce8731c389fc5c20734aad',
    '砍伐 连续砍伐 挖掘 连续挖掘 鱼儿咬钩 抛竿 提鱼上岸 持竿等待 收线 钓鱼角力 提竿拉扯 锤击 连续锤击 手持甲 手持乙 手持丙 开锁 连续开锁 挥镐 挥镐采矿 锯木 连续锯木 劳作甲 劳作乙 劳作丙 持续劳作甲 持续劳作乙 持续劳作丙'],
  ['Large','General','通用','ec263b40704d996692033fc716fc0fcaa11a5089393845fe27877e5f773b2f3e',
    '阵亡 阵亡定格 受击 待机甲 待机乙 标准T姿势'],
  ['Large','MovementBasic','基础移动','2798a62b6f2a1f0f73b8481468fc0aeb7dd3118ceeb1be7db2fc947b7a1221ad',
    '奔跑 行走'],
  ['Large','MovementAdvanced','进阶移动','fe5161d66734d3123eed22d9196fd0e627025f5bb52e25d96c3158046993caaf',
    '后闪 前闪 左闪 右闪'],
  ['Large','CombatMelee','近战','485dcde864e015f76901b0832d9dceadecfa3fc1f9fa31df2423a6af9ec66ad8',
    '单手挥斩 单手突刺 双手攻击 双手持武器待机 双手重砸 格挡 反击 格挡受击 持续防御 双持挥斩 双持连斩 徒手待机 徒手踢腿 徒手出拳 徒手重砸'],
  ['Large','Simulation','生活','fd25a4521cc8cd31f5345848a652590523f7eacec643d6dc6924dbeb444e617c',
    '展示肌肉'],
  ['Large','Special','特殊','7d7254b1e98145f73173b006d0b0a8b1a4c03a2ea22580568bd7aee359d763c2',
    '大型变身（实验）'],
]

// Make a complete sequence discoverable even when a title only describes one step.
export function kaykitTags(clip) {
  const family=clip.split('_')[0]
  if (family==='Ranged') return clip.includes('_Bow_') ? '弓箭 射箭' :
    clip.includes('_Magic_') ? '魔法 施法' : '射击 枪械'
  return ({
    Fishing:'钓鱼 捕鱼', Pickaxe:'采矿 挖矿', Pickaxing:'采矿 挖矿',
    Chop:'砍树 伐木', Chopping:'砍树 伐木', Dig:'挖土', Digging:'挖土',
    Hammer:'挥锤 打铁', Hammering:'挥锤 打铁', Saw:'木工', Sawing:'木工',
    Work:'工作', Working:'工作', Lockpick:'开锁', Lockpicking:'开锁',
    Jump:'跳跃', Dodge:'闪避', Spawn:'出场', Death:'死亡', Sit:'坐下', Lie:'躺下'
  })[family]
}

export const kaykitSets = sets.map(([rig,category,tags,digest,titles]) => {
  const file = 'Rig_'+rig+'_'+category+'.glb'
  const key = 'kay-'+rig[0].toLowerCase()+'-'+category.toLowerCase()
  const label = rig==='Medium' ? '中型人偶' : '大型人偶'
  const url = base+'Rig_'+rig+'/'+file
  return {source:{key,label,pack:'KayKit Character Animations 1.1',file,url,digest,tags},titles:titles.split(' ')}
})
