const test = require('node:test')
const assert = require('node:assert/strict')
const {pathToFileURL} = require('node:url')
const path = require('node:path')
const browser = require('./browser.cjs')

test('GLB front and back render offline, failed replacements leave the view intact', async t=>{
  const b=await browser()
  t.after(()=>b.close())
  const page=await b.newPage({offline:true,viewport:{width:390,height:844},hasTouch:true})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.goto(pathToFileURL(path.resolve(__dirname,'../outputs/ThinkBeyond-Key.html')).href)
  assert.equal(await page.locator('[role=alert]').count(),0,await page.locator('p').textContent())
  const pixels=()=>page.evaluate(()=>{
    const data=ctx.getImageData(0,0,640,640).data
    let gold=0,moment=0
    for(let i=0;i<data.length;i+=4)if(data[i]>155 && data[i+1]>70 && data[i+2]<160){
      gold++;moment+=(i/4)%640-320
    }
    return {gold,moment}
  })
  await page.getByText('正面',{exact:true}).tap()
  const front=await pixels()
  await page.getByText('背面',{exact:true}).tap()
  const back=await pixels()
  assert(front.gold>8000 && back.gold>8000,JSON.stringify({front,back}))
  assert(front.moment>0 && back.moment<0,JSON.stringify({front,back}))
  const result=await page.evaluate(()=>{
    const problems=[]
    for(const fn of [
      ()=>view.load(key,Uint8Array.of(1,2,3)),
      ()=>view.load(key,new Uint8Array(1048577)),
      ()=>weft.view({id:'missing',version:1}),
      ()=>{const tmp=weft.view(key);try{tmp.pixels(64,64)}finally{tmp.free()}},
      ()=>{const tmp=weft.view(key);tmp.free();tmp.pixels(64,64)}
    ]){
      try{fn()}catch(e){problems.push(e.message)}
    }
    show(180)
    return problems
  })
  assert.equal(result.length,5)
  assert.match(result[0],/key.*损坏/)
  assert.match(result[2],/missing/)
  assert.match(result[3],/key.*加载/)
  assert.deepEqual(await pixels(),back)
  assert.deepEqual(errors,[])
})
