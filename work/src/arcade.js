// Public catalog metadata only. Rust owns the board, timing, hits and outcomes.
const arcadeInfo={
  fish:{
    title:'珊瑚湾',label:'大鱼吃小鱼',keywords:'吞噬 小鱼成长 海底 鱼群 fish',
    intro:'带着金色小鱼在珊瑚间觅食。每吃一条就长大一点，红色叹号消失后，曾经追你的鱼也能吃了。小心会追过来的大鲨鱼！',
    guide:'点按、拖动或用方向键控制金鱼，吃小鱼，躲开红色叹号',
    progress:'吃掉',unit:'条鱼',
    hints:['目标改为 8 条鱼','慢一点，给我 5 条命','换成霓虹，时间改为 60 秒'],
    cfg:{theme:'sea',time:45,target:12,lives:3,speed:2,item:'star'}
  },
  snake:{
    title:'青芽巡游',label:'贪吃蛇',keywords:'小蛇 吃星星 snake',
    intro:'带小青芽穿过森林，追上发光的星星。越吃越长，穿过边界能从另一侧绕回来。',
    guide:'方向键或点按蛇头四周转向，可穿墙，别撞到自己',
    progress:'吃到',unit:'',
    hints:['目标改为 5 颗星星','速度慢一点','换成深海，吃 6 颗宝石'],
    cfg:{theme:'wood',time:60,target:8,lives:3,speed:2,item:'star'}
  },
  bricks:{
    title:'霓光碎阵',label:'打砖块',keywords:'弹球 打砖 反弹 挡板 bricks',
    intro:'在晚霞褪去前击碎霓虹晶墙。用挡板边缘接球可以打出更大的角度，漏球会失去一条命。',
    guide:'左右拖动或按左右键接球，让球弹回砖墙',
    progress:'击碎',unit:'块砖',
    hints:['砖块数改为 8','给我 5 条命','换成深海，时间改为 60 秒'],
    cfg:{theme:'neon',time:50,target:12,lives:4,speed:2,item:'gem'}
  },
  memory:{
    title:'潮汐图鉴',label:'翻牌配对',keywords:'记忆 翻卡 益智 卡牌 memory',
    intro:'潮水带来一叠神秘卡牌。开局记住图案的位置，翻出相同的一对。配错会扣一条命，每盘最多六对。',
    guide:'先记图案，盖牌后点两张相同的牌，配错扣一条命',
    progress:'配成',unit:'对',
    hints:['配对数改为 4','给我 8 条命','换成森林，速度快一点'],
    cfg:{theme:'sea',time:45,target:6,lives:6,speed:1,item:'mail'}
  },
  mole:{
    title:'云田鼹鼠',label:'打地鼠',keywords:'地鼠 鼹鼠 敲地鼠 反应 mole',
    intro:'云端菜园的小矿工们轮流探头。每轮找出两只戴黄帽的鼹鼠，留意出洞倒计时，小心红色尖刺。',
    guide:'点戴黄帽的鼹鼠，点到红刺会扣一条命',
    progress:'点中',unit:'只鼹鼠',
    hints:['命中数改为 10','时间改为 45 秒','换成森林，速度快一点'],
    cfg:{theme:'sky',time:25,target:16,lives:3,speed:2,item:'light'}
  },
  salvage:{
    title:'云港打捞',label:'云港打捞',keywords:'出钩 货箱 邮包 salvage',
    intro:'云港的缆绳正随风摇摆。瞄准邮包再出钩，货物运回站台才计分。试试先拿正下方的 10 分，再捞左下方的 30 分。',
    guide:'看准摆动方向，点按画面或按空格出钩，回站后得分',
    progress:'收够',unit:'分',maxPoints:90,
    hints:['目标改成 40 分','限时 60 秒','摆动慢一点'],
    cfg:{theme:'sky',time:45,target:60,lives:3,speed:2,item:'mail'}
  },
  link:{
    title:'星图连线',label:'星图连线',keywords:'连连看 配对 消除 星标 益智 link',
    intro:'在星图中找出相同的图案。连线可经过空格或绕行棋盘外沿，最多转两次弯。清空星图就过关，没有可连的星标时会自动重排。',
    guide:'点两个相同星标，沿空格或外沿连线，最多转两次弯',
    progress:'连成',unit:'对',maxPairs:16,
    hints:['对数改为 8','限时 60 秒','换成深海，6 对，限时 30 秒'],
    cfg:{theme:'neon',time:45,target:12,lives:3,speed:2,item:'star'}
  },
  garden:{
    title:'花圃连片',label:'花圃连片',keywords:'花园 摘花 消除 同色 四向 garden',
    intro:'点一朵花，摘下整片相连的同色花。每朵 10 分，上方的花会落下，空位长出新花。斜角不相连，补位后没有可摘的花就结束。',
    guide:'点按上下左右相连的同色花，至少两朵，每朵 10 分',
    progress:'获得',unit:'分',maxPoints:360,
    hints:['颜色数改为 3','目标改为 60 分','换成云海，限时 60 秒'],
    cfg:{theme:'wood',time:45,target:120,lives:4,speed:2,item:'star'}
  }
}

const arcadeModes=Object.fromEntries(Object.entries(arcadeInfo).map(([mode,entry])=>[mode,entry.label]))
const arcadeSeeds=Object.entries(arcadeInfo).map(([mode,entry],index)=>{
  const id='classic-'+mode
  return {id,pid:id,title:entry.title,author:'思无界',avatar:[1,4,2,3,1,2,3,4][index],
    plays:0,forks:0,intro:entry.intro,allow:true,cfg:{mode,...entry.cfg},v:1,line:[]}
})
if(typeof module!=='undefined'&&module.exports)module.exports={arcadeSeeds}
const pointGame=mode=>Boolean(arcadeInfo[mode]?.maxPoints)
const boardPreview=mode=>pointGame(mode)||mode==='link'
const targetMax=mode=>isPlatform(mode)?3:arcadeInfo[mode]?.maxPoints||arcadeInfo[mode]?.maxPairs||50
const usesLives=mode=>mode!=='chop'&&mode!=='link'&&!pointGame(mode)
const lifeLabel=mode=>mode==='garden'?'颜色数':'生命'
const arcadePosters=new Map()
// Reuse the original canvas artwork and the real starting layout for the catalog.
function posterFor(c){
  if(!boardPreview(c.mode))return art[isBadminton(c)?'sky':isDuel(c)?'neon':arcadeInfo[c.mode]?'classic-'+c.mode:c.theme]
  if(!arcadePosters.has(c.mode)){
    const poster=document.createElement('canvas')
    poster.width=640;poster.height=360
    const ctx=poster.getContext('2d')
    ctx.scale(2/3,2/3)
    const game=weft.newGame({mode:c.mode,...arcadeInfo[c.mode].cfg},0)
    try{
      ctx.fillStyle=c.mode==='link'?'#221844':c.mode==='salvage'?'#7ac8ee':'#73b582'
      ctx.fillRect(0,0,960,540)
      drawArcade(ctx,game.snapshot().arcade,c)
      arcadePosters.set(c.mode,poster.toDataURL('image/webp',.9))
    }finally{game.free()}
  }
  return arcadePosters.get(c.mode)
}
const targetUnit=c=>arcadeInfo[c.mode]?.unit||(c.item==='light'?'只':c.item==='mail'?'封':'颗')+items[c.item]
const actionVerb=mode=>arcadeInfo[mode]?.progress||(mode==='tap'?'点亮':'收集')
const targetLabel=mode=>pointGame(mode)?'目标分':({fish:'吃鱼数量',bricks:'砖块数',memory:'配对数',link:'对数',mole:'鼹鼠数'})[mode]||'数量'
const speedLabel=mode=>({fish:'鱼群速度',bricks:'球速',memory:'翻牌速度',mole:'出洞速度',salvage:'摆动速度'})[mode]||'速度'

if(typeof module!=='undefined' && module.exports)module.exports={arcadeSeeds}
