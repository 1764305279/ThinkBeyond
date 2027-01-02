function physicsStudio(engine) {
  const el = id => document.getElementById(id)
  const note = text => { el('note').textContent = text }
  const payload = el('publicVersion')
  const shared = JSON.parse(payload.textContent)
  payload.textContent = 'null'
  // Capture only the static template, before any local drafts or inputs are loaded.
  const page = document.documentElement.cloneNode(true)
  const prefix = 'thinkbeyond.courts.v1.'
  const examples = {basketball:'篮球，30秒投进8球', billiards:'台球，60秒内打进3个球'}
  let record, candidate, played, savedText
  const court = courtView(engine, el, () => { played = true })

  function describe(cfg) {
    const p = cfg.parameters
    const goal = cfg.preset === 'basketball'
      ? '投进 ' + p.shotCount + ' 球 · ' + ({easy:'简单',normal:'普通',hard:'困难'})[p.difficulty]
      : '打进 ' + p.targetPotted + ' 球 · 共 ' + p.ballCount + ' 球（含白球）· 最多 ' + p.maxStrokes + ' 杆'
    return p.timeSeconds + ' 秒内' + goal
  }

  function valid(item) {
    if (!item || !['basketball','billiards'].includes(item.cfg?.preset)) throw Error('无法识别这个物理预设。')
    const error = engine.validate(item.cfg)
    if (error) throw Error(error)
    if (!Array.isArray(item.origins) || !item.origins.every(x => typeof x.author === 'string' && typeof x.id === 'string'))
      throw Error('无法核对作品来源。')
    return item
  }

  function guard(fn) {
    return event => {
      event?.preventDefault()
      try { fn() } catch (err) { note(err.message || '无法保存，请检查本机存储。') }
    }
  }

  function list() {
    const select = el('saved')
    select.length = 1
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key?.startsWith(prefix)) continue
      try {
        const item = valid(JSON.parse(localStorage.getItem(key)))
        const tag = item.author ? '发布 · ' + item.author : '草稿 · 第 ' + item.rev + ' 版'
        const option = new Option(tag + ' · ' + describe(item.cfg), key)
        select.add(option)
      } catch {
        select.add(new Option('无法识别的版本，原件已保留', key))
      }
    }
  }

  function show(item, next = null) {
    const current = next || item
    valid(current)
    court.reset(current.cfg)
    record = item
    candidate = next
    played = false
    const published = Boolean(item?.author)
    el('rules').textContent = describe(current.cfg)
    const names = current.origins.map(x => x.author)
    if (published) names.push(current.author)
    el('credit').textContent = names.length ? '创作署名 · ' + names.join(' → ') : ''
    el('create').hidden = published
    el('remix').hidden = !published || item.allow !== true
    el('download').hidden = !published
    el('proposal').hidden = !next
    el('publishBox').hidden = !item || published || !!next
    el('label').textContent = item ? '修改当前草稿' : '想玩什么？'
    el('generate').textContent = item ? '预览修改' : '生成试玩'
    el('request').placeholder = item ? '例：目标改为 2 球' : '例：打篮球，30 秒投进 8 球'
    el('save').textContent = item?.id ? '确认修改' : '保存草稿'
    el('changes').textContent = (item ? '原来 · ' + describe(item.cfg) + '\n' : '') + '预览 · ' + describe(current.cfg)
    note(next ? '正在试玩候选，确认后才会保存。' : '')
  }

  function propose() {
    const text = el('request').value.trim()
    const reply = engine.decodePhysics(text, record?.cfg)
    if (reply.error) throw Error(reply.error)
    show(record, {cfg:reply.cfg, origins:record?.origins || []})
    savedText = text
    el('save').disabled = false
  }

  function fresh() {
    record = null
    el('request').value = examples.basketball
    propose()
  }

  function checkRevision() {
    if (record?.id && localStorage.getItem(prefix + record.id) !== JSON.stringify(record))
      throw Error('本机作品已变化，请重新打开后修改。')
  }

  function store(item) {
    const value = JSON.stringify(item)
    localStorage.setItem(prefix + item.id, value)
    list()
    show(item)
    el('request').value = ''
    el('saved').value = prefix + item.id
  }

  el('create').onsubmit = guard(propose)
  el('request').oninput = () => {
    el('save').disabled = el('request').value.trim() !== savedText
    if (el('save').disabled) note('描述已修改，请重新生成预览。')
  }
  el('new').onclick = guard(fresh)
  for (const [id, text] of Object.entries(examples)) {
    el(id).onclick = guard(() => {
      if (record && record.cfg.preset !== id) throw Error('切换玩法请先点新建，当前作品会保留。')
      el('request').value = text
      propose()
    })
  }
  el('save').onclick = guard(() => {
    if (!candidate || savedText !== el('request').value.trim()) throw Error('请重新生成预览。')
    checkRevision()
    const trial = played
    store({...candidate, id:record?.id || crypto.randomUUID(), rev:(record?.rev || 0) + 1})
    played = trial
    note('已保存。可以继续用中文修改，或试玩后发布。')
  })
  el('cancel').onclick = guard(() => {
    if (record) show(record)
    else {
      candidate = null
      el('proposal').hidden = true
      court.pause()
    }
    note('已取消，未写入草稿。')
  })
  el('saved').onchange = guard(() => {
    const key = el('saved').value
    if (!key) return
    show(valid(JSON.parse(localStorage.getItem(key))))
    el('request').value = ''
  })
  el('publish').onclick = guard(() => {
    checkRevision()
    const author = el('author').value.trim()
    if (!played) throw Error('请先在这一版中实际出手一次。')
    if (!author) throw Error('请填写公开署名。')
    store({cfg:record.cfg, id:crypto.randomUUID(), author, origins:record.origins, allow:el('allow').checked})
    note('已固定本机版本。导出的 HTML 可离线打开。')
  })
  el('remix').onclick = guard(() => {
    if (!record?.author || record.allow !== true) return
    document.body.classList.remove('player')
    const copy = {cfg:record.cfg, origins:[...record.origins, {id:record.id,author:record.author}]}
    show(copy, copy)
    savedText = el('request').value = ''
    el('save').disabled = false
    el('author').value = ''
    note('二创保留来源与署名，可以先预览修改，再保存为新草稿。')
    list()
  })
  el('download').onclick = guard(() => {
    if (!record?.author) return
    const {id,cfg,author,allow,origins} = record
    const snapshot = {id,cfg,author,allow,origins:origins.map(({id,author}) => ({id,author}))}
    page.querySelector('#publicVersion').textContent = JSON.stringify(snapshot).replace(/</g,'\\u003c')
    const html = '<!doctype html>\n' + page.outerHTML
    const link = document.createElement('a')
    link.download = 'ThinkBeyond-' + cfg.preset + '-' + id.slice(0,8) + '.html'
    link.href = URL.createObjectURL(new Blob([html], {type:'text/html;charset=utf-8'}))
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  })

  if (shared !== null) {
    document.body.classList.add('player')
    try { show(valid(shared)) }
    catch (err) {
      el('hint').textContent = err.message
      el('run').disabled = el('restart').disabled = true
      el('court').hidden = true
    }
  } else {
    fresh()
    guard(list)()
  }
}
document.addEventListener('DOMContentLoaded', () => physicsStudio(weft))
