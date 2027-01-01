import {buildModel, defaultScene, groundRadius, propColors, harborScene} from './assets.mjs'
import {newProject, validateProject, maxObjects} from './project.mjs'
import {createRenderer, viewport} from './preview.mjs'
import {characterPanel, inspector, presets, scenePanel, thumbnails, workbench} from './controls.mjs'

const unsaved = new Map()
let compiled

function parseProject(text) {
  let project
  try { project = JSON.parse(text) } catch { throw new Error('请打开有效的建模工程 JSON 文件。') }
  const problem = validateProject(project)
  if (problem) throw new Error(problem)
  return project
}

function download(name, type, data) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([data], {type}))
  link.download = 'ThinkBeyond-' + name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
}

function addProp(objects, type) {
  let index = 1
  while (objects.some(obj => obj.id === type + '-' + index)) index++
  // Prefer open ground, even when several copies are added in a row.
  let x = 0, z = 0, best = -1
  for (let i = 0; i <= 80; i++) {
    const radius = Math.sqrt(i) * .36
    const px = Math.cos(i * 2.4) * radius, pz = Math.sin(i * 2.4) * radius
    const space = Math.min(...objects.map(obj => Math.hypot(obj.x - px, obj.z - pz)))
    // Favour the open foreground of the initial three-quarter view.
    const score = space + .07 * px + .14 * pz
    if (score > best) {
      x = Number(px.toFixed(2))
      z = Number(pz.toFixed(2))
      best = score
    }
    if (!objects.length) break
  }
  const id = type + '-' + index
  objects.push({id, type, x, z, yaw: 0, scale: 1, color: propColors[type]})
  return id
}

export function mount(root, wasmBase64, notify, icon, storageKey) {
  compiled ??= new WebAssembly.Module(Uint8Array.from(atob(wasmBase64), c => c.charCodeAt(0)))
  root.innerHTML = workbench(icon)
  const find = selector => root.querySelector(selector)
  const command = name => find('[data-cmd="' + name + '"]')
  const panel = find('.modelPanel')
  const stats = find('.modelStats')
  const storage = find('[data-storage]')
  const file = find('input[type=file]')
  const undo = [], redo = []
  let project = newProject(), kind = 'character', selected, group
  let revision = 0, importId = 0, building = false, closed = false, model
  const preview = viewport(root, compiled, select, drag, notify)

  try {
    const saved = unsaved.get(storageKey) ?? localStorage.getItem(storageKey)
    if (saved) project = parseProject(saved)
    storage.textContent = unsaved.has(storageKey) ? '仅本次会话' : saved ? '已保存到本机' : '修改后自动保存'
  } catch (error) {
    storage.textContent = '本机草稿读取失败'
    notify(error.message)
  }

  function save() {
    const text = JSON.stringify(project)
    try {
      localStorage.setItem(storageKey, text)
      unsaved.delete(storageKey)
      storage.textContent = '已保存到本机'
    } catch {
      if (!unsaved.has(storageKey)) notify('本机存储不可用，请点「保存工程」下载文件。')
      unsaved.set(storageKey, text)
      storage.textContent = '仅本次会话'
    }
  }

  // Coalesce rapid edits. A stale GLB must never replace the displayed model
  // or be offered for download after a tab switch, undo or newer edit.
  async function rebuild() {
    revision++
    model = null
    command('export').disabled = true
    if (building) return
    building = true
    while (!closed) {
      const ticket = revision
      try {
        const result = await buildModel(kind, project.character, project.scene)
        if (closed || ticket !== revision) continue
        preview.display(result, kind === 'scene' ? selected : null)
        model = result
        const size = result.size.map(n => n.toFixed(2)).join(' × ')
        stats.textContent = size + ' m　·　' + result.triangles.toLocaleString('zh-CN') + ' 个三角形'
        command('export').disabled = false
      } catch (error) {
        if (closed || ticket !== revision) continue
        stats.textContent = '预览失败 · ' + error.message
      }
      break
    }
    building = false
  }

  function updateSliders() {
    for (const slider of panel.querySelectorAll('[type=range]')) {
      const value = slider.valueAsNumber
      slider.parentElement.querySelector('output').textContent = value.toFixed(slider.step === '1' ? 0 : 2)
      slider.style.setProperty('--fill', (value - slider.min) / (slider.max - slider.min) * 100 + '%')
    }
  }
  function select(id) {
    const objects = project.scene.objects
    const item = objects.find(obj => obj.id === id) || objects[0]
    selected = item?.id
    find('[data-inspector]').innerHTML = inspector(objects, selected)
    updateSliders()
    preview.highlight(selected)
    return item && {...item}
  }
  function showPanel() {
    panel.innerHTML = kind === 'character' ? characterPanel(project.character) : scenePanel(project.scene)
    if (kind === 'scene') select(selected)
    else updateSliders()
    thumbnails(panel, compiled, project.character).catch(error => {
      if (!closed) notify('缩略图加载失败 · ' + error.message)
    })
  }
  function switchMode(next) {
    kind = next
    group = null
    preview.switchTo(kind)
    for (const button of root.querySelectorAll('.modelModes button')) {
      button.setAttribute('aria-pressed', button.dataset.kind === kind)
    }
    command('top').hidden = kind !== 'scene'
    find('[data-hint]').textContent = kind === 'scene' ? '拖动物件移动 · 拖动空白处旋转' : '拖动旋转 · 滚轮缩放'
    stats.textContent = '正在生成预览…'
    showPanel()
    panel.scrollTop = 0
    rebuild()
  }

  const snapshot = () => ({project: structuredClone(project), kind, selected})
  function updateHistory() {
    command('undo').disabled = !undo.length
    command('redo').disabled = !redo.length
  }
  function edit(change, control = null) {
    if (!control || group !== control) {
      undo.push(snapshot())
      if (undo.length > 50) undo.shift()
      redo.length = 0
      updateHistory()
    }
    group = control
    change()
    if (!control) showPanel()
    else updateSliders()
    save()
    rebuild()
  }
  function restore(from, to) {
    if (!from.length) return
    to.push(snapshot())
    const previous = from.pop()
    project = previous.project
    selected = previous.selected
    updateHistory()
    save()
    switchMode(previous.kind)
  }
  function drag(x, z, gesture) {
    const item = project.scene.objects.find(obj => obj.id === gesture.object.id)
    if (!item || kind !== 'scene' || selected !== item.id) return
    const factor = groundRadius / Math.max(groundRadius, Math.hypot(x, z))
    const nextX = Math.trunc(x * factor * 100) / 100
    const nextZ = Math.trunc(z * factor * 100) / 100
    if (item.x === nextX && item.z === nextZ) return
    edit(() => {
      find('[name=x]').value = item.x = nextX
      find('[name=z]').value = item.z = nextZ
    }, gesture)
  }
  panel.oninput = event => {
    const input = event.target, name = input.name
    if (name === 'object') return select(input.value)
    let value = input.value
    if (input.type === 'checkbox') value = input.checked
    if (input.type === 'range') value = input.valueAsNumber
    let target = project.character
    if (kind === 'scene') {
      target = name === 'ground' ? project.scene : project.scene.objects.find(obj => obj.id === selected)
      if (name === 'x' || name === 'z') {
        const other = name === 'x' ? target.z : target.x
        const bound = Math.floor(Math.sqrt(groundRadius ** 2 - other ** 2) * 100) / 100
        input.value = value = Math.max(-bound, Math.min(bound, value))
      }
    }
    if (target[name] !== value) edit(() => { target[name] = value }, input)
  }
  panel.onchange = () => { group = null }

  file.onchange = async () => {
    const source = file.files[0]
    file.value = ''
    if (!source) return
    const ticket = ++importId, start = revision
    try {
      if (source.size > 64 * 1024) throw new Error('建模工程不能超过 64 KiB。')
      const incoming = parseProject(await source.text())
      const check = createRenderer(compiled)
      try {
        for (const mode of ['character', 'scene']) {
          if (closed || ticket !== importId) return
          check.load(await buildModel(mode, incoming.character, incoming.scene))
        }
      } finally {
        check.clear()
      }
      if (closed || ticket !== importId) return
      if (start !== revision) return notify('当前工程已修改，请重新打开文件。')
      edit(() => { project = incoming; selected = null })
      preview.orient('resetView')
      notify('建模工程已打开，可撤销恢复。')
    } catch (error) {
      if (!closed && ticket === importId) notify(error.message)
    }
  }

  function replaceScene(template) {
    edit(() => { project.scene = structuredClone(template); selected = null })
    preview.orient('resetView')
  }

  const commands = {
    undo: () => restore(undo, redo),
    redo: () => restore(redo, undo),
    open: () => file.click(),
    editHero: () => switchMode('character'),
    save: () => download('model.json', 'application/json', JSON.stringify(project, null, 2)),
    export() {
      if (model) download(kind + '.glb', 'model/gltf-binary', model.buffer)
    },
    delete() {
      edit(() => {
        project.scene.objects = project.scene.objects.filter(obj => obj.id !== selected)
      })
    },
    clearScene() {
      edit(() => { project.scene.objects = [] })
    },
    resetScene: () => replaceScene(defaultScene),
    harbor: () => replaceScene(harborScene)
  }
  root.onclick = event => {
    const button = event.target.closest('button')
    if (!button) return
    const {kind: next, preset, add, cmd} = button.dataset
    if (next && next !== kind) switchMode(next)
    if (preset) edit(() => { project.character = {...presets[preset]} })
    if (add && project.scene.objects.length < maxObjects) {
      edit(() => { selected = addProp(project.scene.objects, add) })
    }
    if (cmd) {
      if (Object.hasOwn(commands, cmd)) commands[cmd]()
      else preview.orient(cmd)
    }
  }
  function shortcut(event) {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.isComposing || document.querySelector('dialog[open]')) return
    const action = {s: 'save', o: 'open', z: event.shiftKey ? 'redo' : 'undo', y: 'redo'}[event.key.toLowerCase()]
    if (!action) return
    event.preventDefault()
    if (!event.repeat) commands[action]()
  }
  updateHistory()
  switchMode(kind)
  document.addEventListener('keydown', shortcut)
  return () => {
    closed = true
    document.removeEventListener('keydown', shortcut)
    preview.destroy()
  }
}
