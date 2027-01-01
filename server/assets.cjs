'use strict'

const {createHash} = require('node:crypto')
const {check, string, integer, flag} = require('./common.cjs')

const formats = {
  effects:['png','jpg','jpeg','webp','gif','json'],
  actions:['glb','json'], models:['glb'], ui:['png','jpg','jpeg','webp']
}
const maxBytes = 12 * 1024 * 1024
const pageSize = 12
const fields = 'id,category,name,tags,description,usage_notes,files,enabled,revision,updated'

function categoryOf(value) {
  check(typeof value === 'string' && Object.hasOwn(formats,value),'请选择素材类目。')
  return value
}

function uniqueName(value,used) {
  const key = value.toLowerCase()
  check(!used.has(key),'标签、组件标识或文件名重复。')
  used.add(key)
  return value
}

function validateBytes(ext,bytes) {
  const at = (s,offset=0) => bytes.subarray(offset,offset+s.length).toString('latin1') === s
  switch (ext) {
    case 'png': return at('\x89PNG\r\n\x1a\n') && at('IHDR',12)
    case 'jpg': case 'jpeg': return at('\xff\xd8\xff')
    case 'webp': return at('RIFF') && at('WEBP',8)
    case 'gif': return at('GIF87a') || at('GIF89a')
    case 'glb': return bytes.length >= 20 && at('glTF') && bytes.readUInt32LE(4) === 2 &&
      bytes.readUInt32LE(8) === bytes.length && at('JSON',16) && bytes.readUInt32LE(12) <= bytes.length-20
    case 'json':
      try {
        const value = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))
        return !!value && typeof value === 'object'
      } catch { return false }
  }
}

// An update either keeps all current bytes or replaces the complete set.
function prepareFiles(category,items,old) {
  const ui = category === 'ui'
  check(Array.isArray(items) && (ui ? items.length >= 2 && items.length <= 32 : items.length === 1),
    ui ? '一套 UI 需要 2 至 32 个组件。' : '请选择一个素材文件。')
  const replace = items.some(file=>file?.data != null)
  check(replace || old?.length === items.length,'请选择完整的素材文件。')
  const roles = new Set(), names = new Set(), contents = []
  let total = 0
  const files = items.map((file,i)=>{
    const name = uniqueName(string(file?.name,120),names)
    const ext = name.split('.').pop().toLowerCase()
    check(!/[\\/:*?"<>|\r\n]/.test(name) && name.lastIndexOf('.')>0 && formats[category].includes(ext),'文件名或格式不支持。')
    const meta = ui ? {role:uniqueName(string(file.role,40),roles),description:string(file.description,160)} : {}
    if (!replace) {
      check(name === old[i].name,'更换文件时请重新上传整套素材。')
      return {...old[i], ...meta}
    }
    check(typeof file.data === 'string' && file.data.length > 0 && file.data.length <= maxBytes*4/3,'文件为空、缺失或过大。')
    const bytes = Buffer.from(file.data,'base64')
    total += bytes.length
    check(total <= maxBytes,'素材总大小不能超过 12 MiB。',413)
    check(bytes.toString('base64') === file.data && validateBytes(ext,bytes),'请检查文件内容与扩展名是否一致。')
    contents.push(bytes)
    return {name,...meta,size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')}
  })
  return {files,contents}
}

function saveAsset(store,actor,body) {
  const {run,one,audit} = store
  const id = body.id == null ? null : integer(body.id,1,2147483647)
  const category = categoryOf(body.category)
  const previous = id && one('SELECT category,files,revision FROM asset_catalog WHERE id=?',id)
  if (id) {
    check(previous && previous.category === category,'找不到该素材。',404)
    check(previous.revision === body.revision,'素材已变更，请刷新后再编辑。',409)
  } else check(body.revision == null,'新素材不应指定版本。')
  const name = string(body.name,80), description = string(body.description,500)
  const usage = string(body.usage,500), enabled = flag(body.enabled)
  check(Array.isArray(body.tags) && body.tags.length && body.tags.length <= 12,'请填写 1 至 12 个标签。')
  const seen = new Set()
  const tags = body.tags.map(tag=>{
    const value = uniqueName(string(tag,24),seen)
    check(!/[,，、\r\n]/.test(value),'请分开填写标签。')
    return value
  })
  const {files,contents} = prepareFiles(category,body.files,previous && JSON.parse(previous.files))
  const searchable = [name,...tags,description,usage,...files.flatMap(f=>[f.name,f.role,f.description])].join('\n')
  const values = [name,JSON.stringify(tags),description,usage,JSON.stringify(files),searchable,enabled,Date.now()]
  const revision = (previous?.revision || 0) + 1
  let key = id
  if (id) {
    run('UPDATE asset_catalog SET name=?,tags=?,description=?,usage_notes=?,files=?,search_text=?,enabled=?,updated=?,revision=revision+1 WHERE id=?',...values,id)
    if (contents.length) run('DELETE FROM asset_parts WHERE asset_id=?',id)
  } else {
    key = run('INSERT INTO asset_catalog(name,tags,description,usage_notes,files,search_text,enabled,updated,category,revision) VALUES(?,?,?,?,?,?,?,?,?,1)',...values,category).lastInsertRowid
  }
  contents.forEach((bytes,slot)=>run('INSERT INTO asset_parts(asset_id,slot,content) VALUES(?,?,?)',key,slot,bytes))
  audit(actor,id?'编辑素材':'新增素材',category+' #'+key+' · v'+revision+(enabled?' · 启用':' · 停用'))
  return {id:key,revision}
}

function manifest(row) {
  const {tags,files,usage_notes,enabled,...rest} = row
  return {...rest,tags:JSON.parse(tags),files:JSON.parse(files),usage:usage_notes,enabled:!!enabled}
}

function listAssets(store,params,forAgent) {
  const category = categoryOf(params.get('category'))
  const q = string(params.get('q') ?? '',80,0)
  const filter = forAgent ? '1' : params.get('filter') || ''
  check(['','0','1'].includes(filter))
  const args = [category]
  let where = ' FROM asset_catalog WHERE category=?'
  if (filter) { where += ' AND enabled=?'; args.push(Number(filter)) }
  if (q) { where += ' AND instr(lower(search_text),lower(?))>0'; args.push(q) }
  const total = store.one('SELECT count(*) AS n'+where,...args).n
  const page = Math.min(integer(Number(params.get('page') ?? 1),1),Math.max(1,Math.ceil(total/pageSize)))
  const rows = store.all('SELECT '+fields+where+' ORDER BY updated DESC,id DESC LIMIT ? OFFSET ?',...args,pageSize,(page-1)*pageSize)
  return {rows:rows.map(manifest),page,size:pageSize,total}
}

function readAsset(store,params) {
  const id = integer(Number(params.get('id')),1,2147483647)
  const revision = integer(Number(params.get('revision')),1,2147483647)
  const item = store.one('SELECT '+fields+' FROM asset_catalog WHERE id=? AND revision=?',id,revision)
  check(item,'该版本不可用，请刷新后再试。',404)
  const result = manifest(item)
  for (const [slot,file] of result.files.entries()) {
    const part = store.one('SELECT content FROM asset_parts WHERE asset_id=? AND slot=?',id,slot)
    check(part,'素材文件不完整。',500)
    file.data = Buffer.from(part.content).toString('base64')
  }
  return result
}

module.exports = {listAssets,saveAsset,readAsset}
