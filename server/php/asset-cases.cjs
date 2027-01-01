'use strict'
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const {createHash} = require('node:crypto')
const {crc32,deflateSync} = require('node:zlib')

function png(r,g,b) {
  function chunk(type,bytes) {
    const chunk = Buffer.alloc(12+bytes.length)
    chunk.writeUInt32BE(bytes.length)
    chunk.write(type,4)
    bytes.copy(chunk,8)
    chunk.writeUInt32BE(crc32(chunk.subarray(4,-4)),chunk.length-4)
    return chunk
  }
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
    chunk('IHDR',Buffer.from([0,0,0,1,0,0,0,1,8,2,0,0,0])),
    chunk('IDAT',deflateSync(Buffer.from([0,r,g,b]))),chunk('IEND',Buffer.alloc(0))])
}

async function exerciseAssets(api) {
  const post = (item,code)=>api('admin/assets',item,code)
  const list = (category,query='',agent=false)=>api('admin/'+(agent?'agents/':'')+'assets?category='+category+query)
  const read = (ref,code)=>api('admin/assets/item?id='+ref.id+'&revision='+ref.revision,undefined,code)
  const files = [
    {name:'main.png',role:'primary',description:'主按钮默认',data:png(12,34,65).toString('base64')},
    {name:'pressed.png',role:'pressed',description:'按下反馈',data:png(12,33,44).toString('base64')}
  ]
  const kit = {category:'ui',name:'海岛套件',description:'用于海滨活动',tags:['海洋','卡通'],
    usage:'开始界面成套使用',enabled:true,files}
  await api('admin/assets?category=ui',undefined,401)
  await api('admin/agents/assets?category=ui',undefined,401)
  await post(kit,401)
  await api('demo',{})
  for (const changes of [{tags:[]},{tags:[' x','X']},{usage:' '},{description:''},{category:'unknown'},
    {files:[files[0]]},{files:[files[0],{...files[1],role:'PRIMARY'}]},
    {files:[files[0],{...files[1],description:''}]},{files:[files[0],{...files[1],data:null}]},
    {files:[files[0],{...files[1],name:'../press.png'}]},
    {files:[files[0],{...files[1],data:Buffer.from('not a picture').toString('base64')}]}]) {
    await post({...kit,...changes},400)
  }
  assert.equal((await list('ui')).total,0)
  const first = await post(kit)
  assert.equal(first.revision,1)
  const item = await read(first)
  assert.deepEqual(item.files.map(f=>f.data),files.map(f=>f.data))
  assert.equal(item.files[0].sha256,createHash('sha256').update(png(12,34,65)).digest('hex'))
  const [meta] = (await list('ui','&q='+encodeURIComponent('按下反馈'),true)).rows
  assert.deepEqual(meta.tags,kit.tags)
  assert.equal(meta.files.length,2)
  assert.ok(meta.files.every(f=>!Object.hasOwn(f,'data')))
  assert.equal((await list('actions')).total,0)
  assert.equal((await list('ui','&q=%25')).total,0)
  assert.equal((await list('ui','&q='+encodeURIComponent('海洋'))).total,1)
  assert.ok(!JSON.stringify(await api('catalog')).includes(kit.name))
  const changed = await post({...meta,name:'沙滩套件',enabled:false})
  await post({...meta,name:'旧版覆盖'},409)
  await read(first,404)
  assert.equal(changed.id,first.id)
  assert.equal((await list('ui','&filter=0',true)).total,0)
  assert.equal((await list('ui','&filter=0')).total,1)
  assert.deepEqual((await read(changed)).files,item.files)
  const replace = {...kit,...changed,files:files.map((f,i)=>({...f,data:files[1-i].data}))}
  const next = await post(replace)
  assert.deepEqual((await read(next)).files.map(f=>f.data),replace.files.map(f=>f.data))
  assert.equal((await list('ui','',true)).total,1)
  const model = readFileSync(join(__dirname,'../../work/models/generated/wall-v1.glb'))
  for (const [category,name,bytes] of [['models','wall.glb',model],['effects','glow.png',png(34,50,90)],
    ['actions','jump.json',Buffer.from(JSON.stringify({frames:'a'.repeat(1100000)}))]]) {
    const ref = await post({...kit,category,name,files:[{name,data:bytes.toString('base64')}]})
    const [f] = (await read(ref)).files
    assert.equal(f.data === bytes.toString('base64'),true)
    assert.equal(f.size,bytes.length)
    assert.equal((await list(category)).total,1)
  }
  await post({...kit,category:'models',files:[files[0]]},400)
  await post({...kit,category:'actions',files:[{name:'walk.json',data:files[0].data}]},400)
  await api('logout',{})
  await read(next,401)
}
module.exports = {exerciseAssets,png}
