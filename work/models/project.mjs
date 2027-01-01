import {defaultCharacter, defaultScene, groundRadius, hairStyles, hatStyles, propTypes, harborScene, sailor} from './assets.mjs'

export const maxObjects = 32
export const ranges = {
  height: [1.2, 2.2, 0.01], head: [0.8, 1.2, 0.01], build: [0.8, 1.2, 0.01],
  x: [-groundRadius, groundRadius, 0.01], z: [-groundRadius, groundRadius, 0.01],
  yaw: [-180, 180, 1], scale: [0.5, 1.6, 0.01]
}

export function newProject() {
  return structuredClone({format:'ThinkBeyondModel', version:1, character:defaultCharacter, scene:defaultScene})
}

export function harborProject() {
  return structuredClone({format:'ThinkBeyondModel', version:1, character:sailor, scene:harborScene})
}

const color = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
const choice = (items, key) => typeof key === 'string' && Object.hasOwn(items, key)
function fields(value, keys) {
  return value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key))
}
function inRange(value, keys) {
  return keys.every(key => Number.isFinite(value[key]) &&
    value[key] >= ranges[key][0] && value[key] <= ranges[key][1])
}

// A modeling project contains editable parameters only. Geometry is rebuilt locally.
export function validateProject(value) {
  if (!fields(value, ['format', 'version', 'character', 'scene']) ||
      value.format !== 'ThinkBeyondModel' || value.version !== 1) return '请选择思无界建模工程（第 1 版 JSON）。'
  const {character, scene} = value
  if (!fields(character, Object.keys(defaultCharacter)) || !choice(hairStyles, character.hair) ||
      !choice(hatStyles, character.hat) || typeof character.pack !== 'boolean' ||
      !inRange(character, ['height', 'head', 'build']) ||
      !['skin','hairColor','coat','scarf','pants'].every(key => color(character[key]))) return '人物外形或颜色无效。'
  const keys = scene?.surface === 'sea' ? ['ground','objects','surface'] : ['ground','objects']
  if (!fields(scene, keys) || !color(scene.ground) || !Array.isArray(scene.objects) ||
      scene.objects.length > maxObjects) return '请检查地面颜色，场景最多可放置 ' + maxObjects + ' 个物件。'
  const ids = new Set(['ground'])
  for (const [index, obj] of scene.objects.entries()) {
    if (!fields(obj, ['id','type','x','z','yaw','scale','color']) ||
        typeof obj.id !== 'string' || !/^[a-z][a-z0-9_-]{0,39}$/.test(obj.id) || ids.has(obj.id) ||
        !choice(propTypes, obj.type) || !color(obj.color) || !inRange(obj, ['x','z','yaw','scale']) ||
        Math.hypot(obj.x, obj.z) > groundRadius + 1e-6) return '场景中第 ' + (index + 1) + ' 个物件的编号、外观或位置无效。'
    ids.add(obj.id)
  }
  return ''
}
