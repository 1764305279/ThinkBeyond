'use strict'
const {execFileSync} = require('node:child_process')
const {existsSync,mkdirSync} = require('node:fs')
const {join} = require('node:path')
const {check,string,integer} = require('./common.cjs')

// Mirrors the PHP service's immutable game.json, main/<id> and fork/<id> contract.
function community(store,repo,seeds,snapshotFor) {
  const {one,all,run} = store
  function git(args,input='') {
    try {
      return execFileSync('git',['--git-dir='+repo,...args],
        {input,encoding:'utf8',windowsHide:true,stdio:'pipe',timeout:15000})
    } catch { check(false,'暂时无法读取 Git 版本库，请检查 Git 和存储权限。',503,'git') }
  }
  const version = id=>seeds.find(s=>s.id===id)||snapshotFor(id)
  const branch = r=>(r.line.length?'fork/':'main/')+r.id
  function refs(games) {
    const names = games.map(r=>'refs/heads/'+branch(r))
    const data = git(['for-each-ref','--format=%(refname:strip=2) %(objectname) %(parent)',...names])
    return new Map(data.trim().split('\n').filter(Boolean).map(row=>{
      const [branch,sha,parent] = row.trim().split(' ')
      return [branch,{branch,sha,parent:parent||null}]
    }))
  }
  function versions(games) {
    if (!existsSync(join(repo,'HEAD'))) {
      mkdirSync(repo,{recursive:true,mode:0o700})
      git(['init','--bare','--quiet'])
    }
    let known = refs(games)
    if (games.some(game=>!known.has(branch(game)))) {
      const chain = games[0].line.map(({id})=>{
        const seed = seeds.find(s=>s.id===id)
        if (seed) return seed
        const row = one("SELECT snapshot FROM reviews WHERE public_id=? AND status IN ('approved','removed','withdrawn')",id)
        check(row,'原版本记录缺失。',409)
        return JSON.parse(row.snapshot)
      })
      const batch = [...chain,...games]
      known = refs(batch)
      const parents = new Map()
      let stream = ''
      for (const [i,game] of batch.entries()) {
        const ref = branch(game)
        const {id,v,title,author,intro,allow,cfg,ui,line} = game
        if (known.has(ref)) {
          parents.set(id,known.get(ref).sha)
          continue
        }
        const mark = ':'+(i+1)
        const base = line.length?'from '+parents.get(line.at(-1).id)+'\n':''
        const time = id.startsWith('shared-')?Math.floor(one('SELECT created FROM reviews WHERE public_id=?',id).created/1000):946684800
        const data = JSON.stringify({id,v,title,author,intro,allow,cfg,ui,line})
        stream += 'commit refs/heads/'+ref+'\nmark '+mark+'\ncommitter ThinkBeyond <games@localhost> '+time+' +0000\n'+
          'data 0\n\n'+base+'M 100644 inline game.json\ndata '+Buffer.byteLength(data)+'\n'+data+'\n\n'
        parents.set(id,mark)
      }
      if (stream) git(['fast-import','--quiet'],stream+'done\n')
      known = refs(games)
    }
    const history = games.map(r=>known.get(branch(r)))
    check(history.every((r,i)=>r && (!i || r.parent===history[0].sha)),'版本来源不匹配。',503)
    const blobs = git(['cat-file','--batch'],history.map(r=>r.sha+':game.json\n').join('')).split('\n')
    return history.map((ref,i)=>{
      const snapshot = JSON.parse(blobs[2*i+1])
      check(snapshot.id===games[i].id,'版本记录不完整。',503)
      return {...ref,...snapshot}
    })
  }
  function list(params,comments,user) {
    const id = string(params.get('id'),80)
    const game = version(id)
    const before = integer(Number(params.get('before')??2147483647),1,2147483647)
    if (comments) {
      const rows = all('SELECT c.id,c.owner,c.byline,c.body,c.created FROM game_comments c JOIN accounts u ON u.id=c.owner '+
        'WHERE c.game=? AND c.id<? AND u.enabled=1 ORDER BY c.id DESC LIMIT 11',id,before)
      const items = rows.slice(0,10).map(({owner,...row})=>({...row,canDelete:owner===user?.id||user?.role==='admin'}))
      return {items,next:rows.length>10?rows[9].id:null}
    }
    const rows = all('SELECT r.id,r.snapshot FROM game_forks f JOIN reviews r ON r.id=f.review JOIN accounts u ON u.id=r.owner '+
      "WHERE f.parent_id=? AND f.review<? AND r.status='approved' AND u.enabled=1 AND json_type(r.snapshot,'$.listed')='true' "+
      'ORDER BY f.review DESC LIMIT 7',id,before)
    const [current,...items] = versions([game,...rows.slice(0,6).map(r=>JSON.parse(r.snapshot))])
    return {current,items,next:rows.length>6?rows[5].id:null}
  }
  function comment(user,data) {
    const {id:owner} = user
    check(owner===data.owner,'账号已切换。',409)
    const game = string(data.game,80)
    version(game)
    if (data.remove!=null) {
      const id = integer(data.remove,1,2147483647)
      const row = one('SELECT owner FROM game_comments WHERE game=? AND id=?',game,id)
      check(row&&(row.owner===owner||user.role==='admin'),'无权删除这条评论。',403)
      run('DELETE FROM game_comments WHERE id=?',id)
      store.audit(owner,'删除游戏评论','#'+id)
      return {ok:true}
    }
    const byline = string(data.byline,24), body = string(data.body,500), request = string(data.request,80,16)
    check(/^[\w-]+$/.test(request))
    run('INSERT INTO game_comments(game,owner,byline,body,created,request_id) VALUES(?,?,?,?,?,?) '+
      'ON CONFLICT(owner,request_id) DO NOTHING',game,owner,byline,body,Date.now(),request)
    const row = one('SELECT id,game,body,byline FROM game_comments WHERE owner=? AND request_id=?',owner,request)
    check(row.game===game&&row.body===body&&row.byline===byline,'请重新提交评论。',409)
    return {id:row.id}
  }
  return {list,comment:(user,data)=>store.transaction(()=>comment(user,data)),record:game=>versions([game])}
}
module.exports = {community}
