const duoLevels={1:'双溪初遇',2:'折返树冠'}
const duoEdits=c=>[
 c.level===1?'换到第 2 关':'换到第 1 关',
 c.time===180?'限时 120 秒':'限时 180 秒',
 c.lives===7?'改为 5 条命':'改为 7 条命'
]

function duoIntent(text,base){
 if(isForestDuo(base))return true
 const q=text.normalize('NFKC').replace(/\s/g,'')
 // Keep legacy platform, duel and sports requests on their own parsers.
 return /森光双旅|冰火人/.test(q)||/^(?:请)?(?:帮我|给我|我想)?(?:开发|做|创建|生成|制作|设计)?(?:一个|一款)?(?:同屏)?(?:双人|两人)(?:同屏)?(?:合作|协作)(?:的?小?游戏)?[。，,！!]*$/.test(q)
}

// Consume each setting once. Unrecognized or conflicting clauses reject the whole edit.
function parseDuo(text,base,forced){
 if(forced)return {error:'请单独创建森光双旅，本次描述未应用。'}
 const help={error:'整条描述未应用。双人协作支持修改关卡、限时、生命和场景，例如“森光双旅，第 2 关，限时 90 秒，5 条命”。'}
 let q=text.normalize('NFKC').trim()
 if(/\d[.,]\d/.test(q))return help
 q=q.replace(/[\s，。,.！!、；;《》]/g,'').replace(/^请?(?:帮我|给我|我想)?(?:开发|做|创建|生成|制作|设计)?(?:一个|一款)?/,'')
 // Consume the reference before parsing themes so its name cannot override a chosen scene.
 const title=q.match(/(?:类似于?|像)?(?:(?:森林)?冰火人|森光双旅)(?:一样)?的?/)
 if(title)q=q.replace(title[0],'')
 const cfg={...(isForestDuo(base)?base:duoRelease.cfg)}
 const theme=q.match(/(?:把场景|将场景|场景|主题|背景)?(?:换成|改成|改为|设为|在)?(森林|云海|深海|霓虹城市|霓虹)(?:里|中)?/)
 if(theme){
  cfg.theme=({森林:'wood',云海:'sky',深海:'sea',霓虹城市:'neon',霓虹:'neon'})[theme[1]]
  q=q.replace(theme[0],'')
 }
 const level=q.match(/(?:关卡)?(?:换到|换成|改为|改成|设为|切换到)?第?(\d+|[一二两])关/)
 if(level){
  cfg.level=sceneNumber(level[1])
  q=q.replace(level[0],'')
 }
 const time=q.match(/(?:限时|时间|时长)?(?:改为|改成|设为|调整为)?(\d+)秒(?:内)?/)
 if(time){
  cfg.time=Number(time[1])
  q=q.replace(time[0],'')
 }
 const lives=q.match(/(?:生命)?(?:改为|改成|设为|调整为|给我|有)?(\d+|[一二两三四五六七八九])条(?:生命|命)?/)
 if(lives){
  cfg.lives=sceneNumber(lives[1])
  q=q.replace(lives[0],'')
 }
 q=q.replace(/的?小?游戏$/,'')
 if(q&&!/^(?:同屏)?(?:双人|两人)(?:同屏)?(?:合作|协作)?(?:平台)?(?:跳跃)?(?:闯关|解谜)?$/.test(q))return help
 if(!q&&!title&&!theme&&!level&&!time&&!lives)return help
 const error=weft.validate(cfg)
 return error?{error}:{cfg,error:''}
}
