// Shared by the offline editor and the publication review service.
const designOptions={
 skin:{glass:'柔光',pixel:'像素',clean:'简约'},
 tone:{mint:'薄荷绿',blue:'天蓝',lilac:'丁香紫',peach:'珊瑚橙',gold:'日光黄'},
 dock:{tr:'右上',tl:'左上',br:'右下',bl:'左下'},
 align:{center:'居中',left:'靠左',right:'靠右'},
 loader:{beam:'流光',dots:'跳动方块',off:'关闭动画'},
 display:{fill:'界面内全屏',inline:'嵌入页面'}
}
const seedData=[
 ['sky','collect','星屿邮差','阿洛',1,12840,86,'驾驶纸飞机，穿过落日的云海。把散落的星光送回远处的灯塔。',45,10,'star',2,true],
 ['neon','avoid','霓虹夜航','Kiro',2,9502,52,'霓虹熄灭前，躲过迎面而来的尖刺，在城市上空坚持到最后。',30,8,'gem',3,true],
 ['wood','tap','萤火森语','青栗',4,8149,36,'用指尖点亮林间的萤火虫，留心藏在暗处的红色尖刺。',30,12,'light',1,true],
 ['sea','collect','深蓝回声','澄空',3,6900,0,'跟随鲸群潜入古老遗迹，找回八颗失落的水晶。',40,8,'gem',1,false]
]
const platformDesign={display:'inline',skin:'pixel',loader:'off'}
const adventures={
 jump:{title:'风铃云阶',prompt:'在云海做横版跳跃，收集星星，60 秒闯 3 关，5 条命。',intro:'沿浮岛一路向上，收齐三颗星星，穿过亮起的门。落空后可以再试，已经拾到的星星会保留。'},
 traps:{title:'霓虹险轨',prompt:'在霓虹城市躲机关，避开尖刺和锯轮，60 秒闯 3 关，5 条命。',intro:'尖刺挡住了去路，锯轮来回巡游。看准空当起跳，安全抵达每一关的出口。'},
 duo:{title:'双灯渡桥',prompt:'森林双人闯关，踩亮开关一起过桥，90 秒闯 3 关，6 条命。',intro:'和身边的朋友同屏合作。各自踩亮同色开关，等桥升起后一起在门口会合。两人共用生命。'}
}
const waterTitle='小水獭泡温泉'
const waterIdea='挖土引水，帮小水獭泡温泉，每关 60 秒，接满 30 滴水。'
const fishTitle='这鱼会躲！'
const bubbleTitle='泡泡岛大作战'
// The server and the browser must agree on the exact fork point of every built-in edition.
function builtInGames(weft){
 const defaults=weft.defaults()
 const featuredSeeds=seedData.map(([theme,mode,title,author,avatar,plays,forks,intro,time,target,item,speed,allow])=>({id:theme,pid:theme,title,author,avatar,plays,forks,intro,allow,cfg:{...defaults,theme,mode,time,target,item,speed},v:1,line:[]}))
 const fishEdition={
  id:'chop',pid:'chop',title:fishTitle,author:'思无界',avatar:3,allow:true,v:1,line:[],
  intro:'一条不肯乖乖躺好的鱼！刀落下时才算命中。它翘头就瞄尾巴，蹦起来就等它落下。',
  cfg:weft.decode('剁鱼',defaults).cfg
 }
 const bubbleEdition={
  id:'bubble',pid:'bubble',title:bubbleTitle,author:'思无界',avatar:1,allow:true,v:1,line:[],
  intro:'和青团、桃桃一起打水仗！用泡泡冲开木箱，捡道具，躲开连锁水花。可挑战电脑，也可在一台设备上和朋友对战。',
  cfg:weft.decode('泡泡对战',defaults).cfg
 }
 const duelSeed={
  id:'duel',pid:'duel',title:'霓虹对决',author:'思无界',avatar:0,plays:0,forks:0,allow:true,
  intro:'赤焰与霜影同屏格斗。按住攻击打出三连击，也可以跳过对手，转身发射能量波。技能冷却 2 秒。',
  cfg:{mode:'duel',time:60,hp:100},v:1,line:[]
 }
 const duoRelease={
  id:'forest-duo',pid:'forest-duo',title:'森光双旅',author:'思无界',avatar:3,plays:0,forks:0,
  intro:'带薄荷兔与琥珀狸穿过彩池。池水和自己同色才安全，踩住同色踏板，帮同伴跳上光桥。',
  allow:true,cfg:{version:3,mode:'duo',theme:'wood',time:120,lives:5,level:1},v:1,line:[]
 }
 const badmintonSeed={
  id:'badminton',pid:'badminton',title:'海滨羽毛球',author:'思无界',avatar:3,
  intro:'在海边球场迎战电脑。向球网移动打向后场，后退击球吊到网前。',
  allow:true,cfg:{mode:'badminton',players:1,target:5},v:1,line:[]
 }
 const spring={id:'spring',pid:'spring',title:waterTitle,author:'思无界',avatar:1,plays:0,forks:0,
  intro:'山泉被岩石挡住了。挖一条水道，让小水獭泡上温泉。第三关有两处泉眼。',
  cfg:weft.decodeWater(waterIdea).cfg,allow:true,v:1,line:[]}
 const arcade=Object.entries(adventures).map(([mode,{title,prompt,intro}],i)=>{
  const {cfg,error}=weft.decode(prompt,defaults)
  if(error||cfg.mode!==mode)throw new Error('闯关模板无效，'+title)
  return {id:mode,pid:mode,title,author:'思无界',avatar:[3,2,1][i],intro,allow:true,cfg,ui:platformDesign,v:1,line:[]}
 })
 return {spring,fishEdition,bubbleEdition,arcade,duelSeed,duoRelease,badmintonSeed,featuredSeeds}
}
if(typeof module!=='undefined' && module.exports)module.exports={seedData,designOptions,builtInGames}
