import {buildModel, defaultCharacter, hairStyles, hatStyles, propColors, propTypes, sailor} from './assets.mjs'
import {maxObjects, ranges} from './project.mjs'
import {createRenderer} from './preview.mjs'

export const presets = {
  探险家: defaultCharacter,
  旅行者: {...defaultCharacter, hair: 'braid', hat: 'beanie', skin: '#c88963', hairColor: '#382a40',
    coat: '#6a6ed2', scarf: '#ff8ba3', pants: '#36305b', height: 1.58, head: 1.08},
  林地向导: {...defaultCharacter, hair: 'bob', hat: 'none', skin: '#f3b687', hairColor: '#9f5537',
    coat: '#e8a340', scarf: '#3c947c', pants: '#465448', pack: false, height: 1.81, build: 1.09},
  航海家: sailor
}

export function workbench(icon) {
  const tool = (cmd, label, symbol) => `<button class="iconBtn" data-cmd="${cmd}" aria-label="${label}" title="${label}">${symbol}</button>`
  return `<div class="modelToolbar">
    <div class="modelModes" aria-label="建模类型">
      <button data-kind="character">人物建模</button><button data-kind="scene">场景建模</button>
    </div>
    <small data-storage></small><div class="push"></div>
    <div class="modelFiles">
      <input hidden type="file" accept=".json,application/json">
      <button data-cmd="open" aria-label="打开建模工程" title="打开建模工程 (Ctrl+O)">${icon('folder')}<span>打开工程</span></button>
      <button data-cmd="save" aria-label="保存建模工程" title="保存建模工程 (Ctrl+S)">${icon('download')}<span>保存工程</span></button>
      <button class="btn primary" data-cmd="export" disabled>${icon('publish', 17)}导出 GLB</button>
    </div>
  </div>
  <div class="modelWorkspace">
    <section class="modelStage" aria-label="三维预览">
      <div class="modelViewBar">
        <div class="modelTools">${tool('undo', '撤销', icon('undo'))}${tool('redo', '重做', icon('undo'))}</div>
        <div class="modelTools">
          <button data-cmd="front">正面</button><button data-cmd="back">背面</button><button data-cmd="top" hidden>俯视</button>
          ${tool('resetView', '重置视角', icon('reset'))}
        </div>
      </div>
      <canvas data-preview aria-label="模型预览，可拖动旋转视角"></canvas>
      <div class="modelFoot"><span data-hint></span>
        <div class="modelTools">${tool('farther', '缩小', '−')}<span data-zoom></span>${tool('closer', '放大', icon('plus', 16))}</div>
      </div>
      <div class="modelStats" role="status"></div>
    </section>
    <aside class="modelPanel" aria-label="模型属性"></aside>
  </div>`
}

function slider(name, label, value, unit = '') {
  const [min, max, step] = ranges[name]
  return `<label class="modelSlider">${label}<input type="range" name="${name}" min="${min}" max="${max}" step="${step}" value="${value}"><span><output></output>${unit}</span></label>`
}

function color(name, label, value) {
  return `<label class="modelSwatch"><input type="color" name="${name}" value="${value}" aria-label="${label}">${label}</label>`
}

function dropdown(name, label, choices, value) {
  const options = Object.entries(choices).map(([key, text]) =>
    `<option value="${key}" ${key === value ? 'selected' : ''}>${text}</option>`)
  return `<label>${label}<select name="${name}">${options.join('')}</select></label>`
}

export function characterPanel(person) {
  const looks = Object.keys(presets).map(label =>
    `<button data-preset="${label}"><canvas width="176" height="144"></canvas>${label}</button>`)
  return `<h2>人物预设</h2><div class="modelShelf looks">${looks.join('')}</div>
    <div class="modelPair">${dropdown('hair', '发型', hairStyles, person.hair)}${dropdown('hat', '帽子', hatStyles, person.hat)}</div>
    <label class="modelPack">探险背包<input name="pack" type="checkbox" role="switch" ${person.pack ? 'checked' : ''}></label>
    <h2>身体比例</h2>
    ${slider('height', '身高', person.height, ' m')}
    ${slider('head', '头部', person.head, '×')}
    ${slider('build', '体型', person.build, '×')}
    <h2>人物配色</h2>
    <div class="modelColors">
      ${color('skin', '肤色', person.skin)}${color('hairColor', '头发', person.hairColor)}
      ${color('coat', '外套', person.coat)}${color('scarf', '围巾', person.scarf)}${color('pants', '裤子', person.pants)}
    </div>`
}

export function scenePanel(scene) {
  const full = scene.objects.length >= maxObjects
  const props = Object.entries(propTypes).map(([type, label]) =>
    `<button data-add="${type}" aria-label="添加${label}" ${full ? 'disabled' : ''}><canvas width="128" height="100"></canvas>${label}</button>`)
  return `<h2>场景预设<small>更换可撤销</small></h2>
    <div class="modelTemplates">
      <button data-cmd="resetScene">林间营地</button><button data-cmd="harbor">灯塔海岸</button>
    </div>
    <h2>添加物件<small>${scene.objects.length} / ${maxObjects}</small></h2>
    <div class="modelShelf props">${props.join('')}</div>
    <div data-inspector></div>
    <div class="modelGround">${color('ground', scene.surface === 'sea' ? '海水颜色' : '地面颜色', scene.ground)}
      <button data-cmd="clearScene" ${scene.objects.length ? '' : 'disabled'}>清空物件</button>
    </div>`
}

export function inspector(objects, selected) {
  if (!objects.length) return '<p>从上方选择物件，放进场景。</p>'
  const choices = Object.fromEntries(objects.map(obj => [obj.id, propTypes[obj.type] + ' · ' + obj.id]))
  const item = objects.find(obj => obj.id === selected)
  return `<h2>物件属性<button data-cmd="delete">删除</button></h2>
    ${dropdown('object', '当前物件', choices, selected)}
    ${slider('x', '位置 X', item.x, ' m')}
    ${slider('z', '位置 Z', item.z, ' m')}
    ${slider('yaw', '朝向', item.yaw, '°')}
    ${slider('scale', '缩放', item.scale, '×')}
    ${item.type === 'hero' ? '<button data-cmd="editHero">编辑人物外观 →</button>' : color('color', '物件颜色', item.color)}`
}

// Render the actual editable meshes in the palette without replacing the main
// viewport's picking buffer. Offscreen thumbnails stop when the panel closes.
export async function thumbnails(panel, module, character) {
  const renderer = createRenderer(module)
  try {
    for (const canvas of panel.querySelectorAll('.modelShelf canvas')) {
      if (!canvas.isConnected) return
      const {preset, add} = canvas.parentElement.dataset
      const model = preset || add === 'hero'
        ? await buildModel('character', presets[preset] || character)
        : await buildModel('prop', null, {type: add, color: propColors[add]})
      if (!canvas.isConnected) return
      renderer.load(model)
      renderer.draw(canvas, {yaw: .33, pitch: preset ? .11 : .29, zoom: preset ? 1.12 : 1.07})
    }
  } finally {
    renderer.clear()
  }
}
