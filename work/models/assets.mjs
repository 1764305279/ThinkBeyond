import {Box3, Mesh, MeshStandardMaterial, Scene, Vector3} from 'three'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {explorer, island, prop} from './shapes.mjs'

export const hairStyles = {short: '短发', bob: '齐肩发', braid: '双辫', none: '光头'}
export const hatStyles = {cap: '探险帽', beanie: '针织帽', captain: '船长帽', none: '无帽'}
export const defaultCharacter = {
  hair: 'short', hat: 'cap', skin: '#f6c391', hairColor: '#613c35',
  coat: '#2bb4a2', scarf: '#ff7545', pants: '#39465e',
  height: 1.7, head: 1, build: 1, pack: true
}

export const sailor = {...defaultCharacter, hat: 'captain', hair: 'bob', hairColor: '#473343',
  coat: '#234e86', scarf: '#ff6042', pants: '#f9ebc5', pack: false, height: 1.76}

export const propTypes = {
  hero: '我的人物', tree: '松树', house: '木屋', rock: '岩石',
  fire: '篝火', flower: '野花', chest: '宝箱', beacon: '灯塔',
  sailboat: '帆船', pier: '木码头', gull: '海鸥', buoy: '浮标'
}
export const propColors = {
  hero: defaultCharacter.coat, tree: '#238762', house: '#c54b39', rock: '#838096',
  fire: '#f95721', flower: '#fff7da', chest: '#c97132', beacon: '#d74334',
  sailboat: '#ed6244', pier: '#c98953', gull: '#fff8e3', buoy: '#f85a3d'
}
export const groundRadius = 4

function place(id, x, z, yaw, scale, color) {
  const type = id.split('-')[0]
  return {id, type, x, z, yaw, scale, color: color ?? propColors[type]}
}

export const defaultScene = {
  ground: '#8cc65b',
  objects: [
    place('hero-1', -.57, 1.18, 36, 1),
    place('house-1', -1.14, -1.17, 20, 1),
    place('tree-1', -3.16, -.82, 0, 1.06),
    place('tree-2', .19, -3.18, 15, 1.24, '#267668'),
    place('tree-3', 1.89, -2.25, 5, .94),
    place('tree-4', -3.03, .82, 21, .64, '#53a856'),
    place('fire-1', .97, 1.08, 0, 1),
    place('chest-1', 2.37, .01, -9, 1),
    place('rock-1', 2.91, -1.41, 11, .86),
    place('rock-2', 2.74, 2.01, 55, .58),
    place('flower-1', -1.84, 2.08, 25, 1),
    place('flower-2', -.07, 2.81, 38, .85, '#ff9640'),
    place('flower-3', 1.47, -.72, 5, .92, '#ff9399')
  ]
}

export const harborScene = {
  ground: '#269ec3', surface: 'sea',
  objects: [
    place('hero-1', -.92, 1.04, 33, 1, sailor.coat),
    place('pier-1', -.92, .67, 0, 1),
    place('beacon-1', -2.05, -1.94, 33, .94),
    place('rock-1', -2.87, -1.32, 16, 1.03),
    place('rock-2', -1.62, -1.29, 88, .8),
    place('rock-3', -1.28, -2.49, -15, .68),
    place('rock-4', -3.29, .11, 55, .58),
    place('sailboat-1', 1.75, -.38, 12, 1.12),
    place('buoy-1', 2.1, 2.27, 10, .95),
    place('buoy-2', -.12, -3.19, 0, .74, '#ffac23'),
    place('gull-1', .13, -2.52, 38, 1.32),
    place('gull-2', -2.84, .62, 62, .85)
  ]
}

// Use the local deck footprint even after rotating, scaling or moving a pier.
function deckHeight(item, objects) {
  let height = 0
  for (const dock of objects) {
    if (dock.type !== 'pier') continue
    const angle = dock.yaw * Math.PI / 180
    const dx = item.x - dock.x, dz = item.z - dock.z
    const x = Math.cos(angle) * dx - Math.sin(angle) * dz
    const z = Math.sin(angle) * dx + Math.cos(angle) * dz
    if (Math.abs(x) <= .825 * dock.scale && Math.abs(z) <= 1.5 * dock.scale) {
      height = Math.max(height, .2 * dock.scale)
    }
  }
  return height
}

function assemble(kind, character, scene, source) {
  const material = new MeshStandardMaterial({vertexColors: true, metalness: 0, roughness: 1})
  function add(id, geometry) {
    const mesh = new Mesh(geometry, material)
    mesh.name = id
    source.add(mesh)
  }
  if (kind === 'character') return add('character', explorer(character))
  if (kind === 'prop') return add('prop', prop(scene.type, scene.color))
  if (kind !== 'scene') throw new Error('未知的建模类型。')
  add('ground', island(scene.ground, scene.surface))
  for (const item of scene.objects) {
    const {id, type, color, x, z, yaw, scale} = item
    const geometry = type === 'hero' ? explorer(character) : prop(type, color)
    const y = type === 'hero' || type === 'chest' ? deckHeight(item, scene.objects) : 0
    add(id, geometry.scale(scale, scale, scale).rotateY(yaw * Math.PI / 180).translate(x, y, z))
  }
}

function sameAttribute(expected, actual) {
  if (actual?.itemSize !== 3 || actual.count !== expected.count) return false
  const a = expected.array, b = actual.array
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false
  }
  return true
}

export function verify(source, loaded) {
  const {scene, parser: {json}} = loaded
  if (json.buffers.length !== 1 || json.buffers[0].uri || json.images || json.textures ||
      json.skins || json.animations || json.extensionsUsed || loaded.scenes.length !== 1 ||
      scene.children.length !== source.children.length) {
    throw new Error('GLB 回读发现额外资源或节点不匹配。')
  }
  // All transforms are baked. Matching every vertex, normal and its order
  // checks orientation and winding as well as the overall bounding box.
  for (const [index, original] of source.children.entries()) {
    const mesh = scene.children[index]
    if (!mesh.isMesh || mesh.name !== original.name || mesh.children.length ||
        !mesh.matrix.equals(original.matrix) || mesh.geometry.index ||
        !['position', 'normal', 'color'].every(key =>
          sameAttribute(original.geometry.attributes[key], mesh.geometry.attributes[key]))) {
      throw new Error(original.name + ' 的几何或朝向与源模型不一致。')
    }
    const material = mesh.material
    if (!material.isMeshStandardMaterial || !material.vertexColors || material.roughness !== 1 ||
        material.metalness !== 0 || !material.color.equals(original.material.color)) {
      throw new Error(original.name + ' 的材质与源模型不一致。')
    }
  }
  const bounds = new Box3().setFromObject(scene)
  if (!bounds.equals(new Box3().setFromObject(source))) throw new Error('GLB 回读尺寸不一致。')
  return bounds.getSize(new Vector3()).toArray()
}

function dispose(scene) {
  const materials = new Set()
  scene.traverse(node => {
    if (!node.isMesh) return
    node.geometry.dispose()
    materials.add(node.material)
  })
  for (const material of materials) material.dispose()
}

export async function buildModel(kind, character, scene) {
  return exportVerified(source => assemble(kind, character, scene, source))
}

export async function exportVerified(assembleSource) {
  const source = new Scene()
  let loaded
  try {
    assembleSource(source)
    const ids = source.children.map(mesh => mesh.name)
    const triangles = source.children.reduce((sum, mesh) => sum + mesh.geometry.attributes.position.count / 3, 0)
    if (new Set(ids).size !== ids.length) throw new Error('场景中的对象编号重复。')
    if (ids.length > 40 || triangles > 128000) throw new Error('模型过大，请减少场景中的物件。')
    const buffer = await new GLTFExporter().parseAsync(source, {binary: true})
    if (buffer.byteLength > 16 * 1024 * 1024) throw new Error('模型文件超过 16 MiB。')
    loaded = await new GLTFLoader().parseAsync(buffer, '')
    const size = verify(source, loaded)
    return {buffer, size, ids, triangles}
  } finally {
    dispose(source)
    if (loaded) dispose(loaded.scene)
  }
}
