'use strict'
const assert = require('node:assert/strict')
module.exports = async ({api,guest,user,git,id})=>{
  const view = key=>'v1/forks?id='+key
  const comments = key=>'v1/comments?id='+key
  const owner = user.id
  const submit = (release,code=200)=>api('reviews',{owner,release},code)
  const approve = async review=>{
    await api('admin/reviews',{id:review.id,action:'approve'})
    return id(review.id)
  }
  const root = (await guest(view('wood'))).current
  assert.equal(root.cfg.target,12)
  assert.equal(root.parent,null)
  assert.equal(root.branch,'main/wood')
  const release = {id:'branch-one',title:'八只萤火虫',author:'小溪',intro:'在林间寻找萤火虫',v:1,
    cfg:{...root.cfg,target:8},allow:true,source:'wood',listed:true}
  await submit({...release,source:'sea'},409)
  const first = await submit(release)
  assert.deepEqual((await guest(view('wood'))).items,[])
  await guest(comments(id(first.id)),undefined,404)
  const a = await approve(first)
  const second = await submit({...release,id:'branch-two',author:'晨风',cfg:{...root.cfg,target:5}})
  const b = await approve(second)
  const third = await submit({...release,id:'branch-child',source:a,author:'听雨',allow:false})
  const c = await approve(third)
  await approve(await submit({...release,id:'branch-hidden',listed:false}))
  const page = await guest(view('wood'))
  assert.deepEqual(page.items.map(x=>x.id),[b,a])
  assert.equal(page.current.sha,root.sha)
  assert.equal(page.items[0].parent,root.sha)
  const child = await guest(view(a))
  assert.equal(child.items[0].id,c)
  assert.equal(child.items[0].parent,page.items[1].sha)
  assert.deepEqual(child.items[0].line.map(x=>x.author),['青栗','小溪'])
  assert.equal(git('rev-parse','fork/'+c+'^^'),root.sha)
  assert.equal(git('merge-base','fork/'+b,'fork/'+c),root.sha)
  assert.equal(JSON.parse(git('show','fork/'+a+':game.json')).cfg.target,8)
  assert.equal(JSON.parse(git('show','main/wood:game.json')).cfg.target,12)
  assert.deepEqual(Object.keys(JSON.parse(git('show','fork/'+b+':game.json'))).sort(),
    ['allow','author','cfg','id','intro','line','title','v'])
  await guest(view('wood')+'&before=0',undefined,400)
  const post = {game:a,owner,byline:'流星',body:'<b>好玩！</b>',request:'fixture-comment-01'}
  const send = (body,code=200)=>api('v1/comments',body,code)
  await guest('v1/comments',post,401)
  await send({...post,owner:owner+1},409)
  await send({...post,body:'   '},400)
  await send({...post,body:'长'.repeat(501)},400)
  const comment = await send(post)
  assert.deepEqual(await send(post),comment)
  await send({...post,body:'不同内容'},409)
  const rows = (await guest(comments(a))).items
  assert.equal(rows.length,1)
  assert.equal(rows[0].body,post.body)
  assert.equal(rows[0].byline,post.byline)
  assert.equal(rows[0].canDelete,false)
  assert.ok(!('owner' in rows[0]))
  assert.equal((await api(comments(a))).items[0].canDelete,true)
  assert.deepEqual((await guest(comments(b))).items,[])
  await send({owner,game:b,remove:comment.id},403)
  await send({owner,game:a,remove:comment.id})
  assert.deepEqual((await guest(comments(a))).items,[])
  await api('reviews/withdraw',{owner,id:first.id,status:'approved'})
  assert.deepEqual((await guest(view('wood'))).items.map(x=>x.id),[b])
  await guest(view(a),undefined,404)
  await guest(comments(a),undefined,404)
  await send({...post,request:'fixture-comment-02'},404)
  await api('admin/reviews',{id:second.id,action:'remove',reason:'测试下架'})
  assert.deepEqual((await guest(view('wood'))).items,[])
}
