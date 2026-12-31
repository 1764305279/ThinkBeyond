const path=require('path'),fs=require('fs'),{pathToFileURL}=require('url')
let b
;(async()=>{
 b=await require('./browser.cjs')()
 const p=await b.newPage({locale:'zh-CN'});await p.goto(pathToFileURL(path.resolve('outputs/ThinkBeyond.html')).href)
 let flags=[]
 for(const [w,h] of [[320,568],[360,780],[375,812],[390,844],[430,932],[501,840],[768,1024],[820,900],[980,640],[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080]]){
  await p.setViewportSize({width:w,height:h})
  let res=await p.evaluate(async()=>{
    const findings=[]
    const check=(where)=>{
      let bad=[...document.querySelectorAll('#app *,dialog[open] *')].filter(x=>{
        if(!x.clientWidth||x.tagName==='TEXTAREA'||x.tagName==='INPUT'||x.closest('svg'))return false
        const b=x.getBoundingClientRect()
        return x.scrollWidth-x.clientWidth>3||b.left<-1||b.right>innerWidth+2||x.tagName==='BUTTON'&&x.scrollHeight>x.clientHeight+4
      }).map(x=>(x.tagName+'.'+x.className+' '+Math.floor(x.clientWidth-x.scrollWidth))).filter(x=>!x.includes('.projectName'))
      if(bad.length||document.body.scrollWidth>innerWidth)findings.push([where,bad.slice(0,6)])
    }
    go('home');check('home')
    const center=document.documentElement.clientWidth/2
    const checkCenter=selector=>{
      const rect=document.querySelector(selector)?.getBoundingClientRect()
      if(!rect||!rect.width||Math.abs(rect.left+rect.width/2-center)>1)findings.push(['off center',selector])
    }
    for(const selector of ['.hero h1','.composer','.modelTrigger'])checkCenter(selector)
    $('.modelTrigger')?.click()
    checkCenter('.modelPopup')
    const popup=$('.modelPopup')?.getBoundingClientRect()
    if(!popup||popup.left<0||popup.right>innerWidth||popup.top<0||popup.bottom>innerHeight)findings.push(['menu out of view'])
    $('.modelTrigger')?.click()
    const checkGuide=where=>{
      check(where)
      const d=$('#dialog'),rect=d.getBoundingClientRect()
      if(!d.open||rect.top<0||rect.bottom>innerHeight+1||d.scrollWidth>d.clientWidth+1)findings.push([where,'guide clipped'])
      for(const button of $$('#guided button')){
        if(button.getBoundingClientRect().height<43)findings.push([where,'small target',button.dataset.a])
      }
    }
    actions.guided();checkGuide('choose action')
    $('#guided [data-id=tap]').click();checkGuide('choose count')
    $('#guided [data-id="12"]').click();checkGuide('review')
    $('#guided [data-id=time]').click();checkGuide('edit timer')
    actions.cancel()
    $('#idea').value='森林里 10 秒点击 12 只萤火虫'
    actions.create();checkGuide('repair')
    actions.cancel()
    go('discover');check('discover')
    go('player','sky');game.exit();check('play')
    remix(lookup('sky'));check('fork')
    makeProject(hints[0],defaults);check('studio')
    actions.adjust();checkGuide('adjust')
    $('#guided [data-id=late]').click();checkGuide('adjust difficulty')
    actions.cancel()
    let stage=$('.board').getBoundingClientRect()
    let bg=$('.stage').getBoundingClientRect()
    if(stage.top<bg.top-1)findings.push(['clippedTop',Math.round(bg.top-stage.top)])
    publish();check('playtest required')
    actions.cancel();playtested.add(project().versions[0]);publish();check('publish')
    actions.cancel();actions.params();check('params');actions.design();check('design');go('mine');check('mine')
    makeProject(sceneExamples[1],decode(sceneExamples[1]).cfg);check('scene studio')
    for(const device of ['portrait','landscape','fit']){
      const selector=$('#previewDevice')
      selector.value=device
      selector.dispatchEvent(new Event('change'))
      const r=$('#board').getBoundingClientRect()
      const target=device==='portrait'?390/844:device==='landscape'?844/390:16/9
      if(Math.abs(r.width/r.height-target)>.01||r.left<0||r.right>innerWidth+1)findings.push(['device',device,r.width,r.height])
      if($('#board').dataset.state!=='new')findings.push(['device started game'])
    }
    actions.sceneEdit();check('scene editor')
    $('#sceneEditor [data-select=boat]').click()
    $('.sceneAsset').open=true
    check('hidden exit properties')
    $('#sceneEditor [data-scene=cancel]').click()
    makeProject(sceneExamples[2],decode(sceneExamples[2]).cfg)
    actions.sceneEdit()
    $('.sceneAsset').open=true
    check('spatial properties')
    $('#spatialEditor [data-scene=cancel]').click()
    go('mine');check('scene cards')
    return findings
  })
  if(res.length)flags.push([w,res])
 }
 console.log('layout checks',JSON.stringify(flags).slice(0,1500))
 if(flags.length)throw new Error('Viewport layout regression')
 const qs=['做一个云海收集游戏，30 秒内收集 8 颗星星，有 3 条命。','改成深海收集 6 个宝石，速度慢一点','森林点击十只萤火虫','做一个赛博朋克躲避游戏，存活 45 秒','在云海里点亮 5 颗星星','时长设为 90 秒，增加到5条命','森林里点击12只萤火虫，限时0秒','用10秒收集50个目标','做一个联网赛车','先别改时间，换成白天','把森林换成深海','把信封换成星星','把霓虹城市换成云海','坚持 1 分钟','云海，目标从8个改成12个']
 console.log('intent test',await p.evaluate(s=>s.map(q=>{let {cfg:c,error}=decode(q);return error?'rejected':[c.theme,c.mode,c.item,c.target,c.time,c.lives,c.speed].join('/')}),qs))
 const sharp=require('sharp')
 for(let f of ['home','studio','remix']){
  const img=sharp('work/shots/'+f+'.png')
  const pixels=await img.resize(8,6,{fit:'fill'}).removeAlpha().raw().toBuffer()
  console.log(f,pixels.toString('hex').match(/.{48}/g).map(x=>x.match(/.{6}/g).join(' ')).join('\n'))
 }
})().catch(e=>{console.log(e.message.slice(0,200));process.exitCode=1}).finally(async()=>b?.close())
