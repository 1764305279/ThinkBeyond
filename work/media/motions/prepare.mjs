import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'

// This runs only in an offline authoring page, never in an exported game.
function check(ok, message) { if (!ok) throw new Error(message) }
function near(a, b, label, epsilon=1e-5) {
  check(a.length === b.length, label + ' length mismatch')
  for (let i = 0; i < a.length; i++) {
    check(Math.abs(a[i] - b[i]) <= epsilon, label + ' mismatch at ' + i)
  }
}

function objects(root) {
  const all = []
  root.traverse(node => { if (node !== root) all.push(node) })
  return all
}

function verifyGeometry(before, after) {
  const original = objects(before), restored = objects(after)
  check(original.length === restored.length, 'node count')
  for (const [i, node] of original.entries()) {
    const target = restored[i], label = node.name
    check(label === target.name && node.isBone === target.isBone, 'node ' + label + ' vs ' + target.name)
    check(original.indexOf(node.parent) === restored.indexOf(target.parent), 'parent ' + label)
    near(node.matrixWorld.elements, target.matrixWorld.elements, label + ' world transform')
    if (!node.isMesh) continue
    const {geometry, material, skeleton} = node
    check(target.isMesh && target.isSkinnedMesh === node.isSkinnedMesh, 'mesh ' + label)
    if (geometry.index) near(geometry.index.array, target.geometry.index.array, 'faces', 0)
    for (const [attr, data] of Object.entries(geometry.attributes)) {
      near(data.array, target.geometry.getAttribute(attr).array, label + ' ' + attr)
    }
    near([...material.color, material.metalness, material.roughness, material.side],
      [...target.material.color, target.material.metalness, target.material.roughness, target.material.side], 'material')
    if (material.map) {
      const image = m => {
        const {width, height} = m.image
        const ctx = new OffscreenCanvas(width, height).getContext('2d')
        ctx.drawImage(m.image, 0, 0)
        return ctx.getImageData(0, 0, width, height).data
      }
      near(image(material.map), image(target.material.map), 'texture', 0)
    }
    if (skeleton) {
      check(skeleton.bones.length === target.skeleton.bones.length, 'bone count')
      skeleton.bones.forEach((bone, j) => {
        check(bone.name === target.skeleton.bones[j].name, 'joint ' + j)
        near(skeleton.boneInverses[j].elements, target.skeleton.boneInverses[j].elements, 'inverse bind')
      })
    }
  }
  const a = new T.Box3().setFromObject(before, true), b = new T.Box3().setFromObject(after, true)
  near([...a.min, ...a.max], [...b.min, ...b.max], 'bounds')
  return {bounds: [[...b.min], [...b.max]], nodes: restored.length,
    bones: restored.filter(x => x.isBone).length, meshes: restored.filter(x => x.isMesh).length}
}

async function load(bytes) {
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,new DataView(bytes).getUint32(12,true))))
  check(json.buffers.length === 1 && !json.buffers[0].uri && !json.images?.some(i => i.uri), 'external reference')
  const model = await new GLTFLoader().parseAsync(bytes, '')
  model.scene.updateMatrixWorld(true)
  return model
}

let model, renderer
export async function prepare(input, key) {
  const source = await load(Uint8Array.fromBase64(input).buffer)
  const scene = new T.Scene()
  scene.add(...source.scene.children)
  if (['barbarian','mage','rogue','rogue-hooded'].includes(key)) {
    // Keep clothing and the skinned character, remove mutually exclusive hand props.
    for (const node of objects(scene)) {
      if (node.isMesh && !node.isSkinnedMesh && !/_(Hat|Cape)$/.test(node.name)) node.removeFromParent()
    }
  }
  if (key === 'knight') {
    // The source equips seven mutually exclusive accessories at once.
    for (const node of objects(scene)) {
      if (/^([12]H_Sword|.+_Shield)/.test(node.name) && node.isMesh) node.removeFromParent()
    }
  }
  scene.updateMatrixWorld(true)
  // Keep the two rigs legible at thumbnail size and distinguish the limbs.
  if (key.startsWith('kay-')) {
    const large = key.startsWith('kay-l-')
    for (const mesh of objects(scene).filter(n=>n.isMesh)) {
      mesh.material = mesh.material.clone()
      mesh.material.color.set(mesh.name.includes('_Head') ? 0xffdfaa :
        mesh.name.includes('_Leg') ? 0x46557b : mesh.name.includes('_Arm') ?
        (large ? 0xffb458 : 0x6ee6d5) : (large ? 0xec634a : 0x2575b8))
    }
  }
  const keepReference = /^kay-[ml]-general$/.test(key)
  const animations = source.animations.filter(clip => keepReference || !/^(?:A_)?T-?Pose$/i.test(clip.name))
  for (const clip of animations) {
    check(clip.validate(), clip.name + ' malformed keys')
    for (const track of clip.tracks) {
      const obj = scene.getObjectByName(T.PropertyBinding.parseTrackName(track.name).nodeName)
      check(obj, clip.name + ' missing node ' + track.name)
    }
    clip.optimize()
  }
  const binary = await new GLTFExporter().parseAsync(scene, {binary:true, animations, trs:true})
  model = await load(binary)
  const stats = verifyGeometry(scene, model.scene)
  check(model.animations.length === animations.length, 'missing clips')
  for (const [i, clip] of animations.entries()) {
    const saved = model.animations[i]
    check(clip.name === saved.name && clip.duration === saved.duration && clip.tracks.length === saved.tracks.length, clip.name)
    for (const [j, track] of clip.tracks.entries()) {
      const out = saved.tracks[j]
      check(track.name === out.name && track.getInterpolation() === out.getInterpolation(), 'track ' + track.name)
      near(track.times, out.times, track.name + ' time', 0)
      near(track.values, out.values, track.name + ' keyframes', 0)
    }
  }
  // A short clip may repeat a single pose. Keep its original frame grid for
  // published projects, but let the editor distinguish it from an animation.
  const poses = model.animations.filter(clip => clip.tracks.every(track => {
    const stride = track.getValueSize()
    return track.values.every((v,i) => Math.abs(v-track.values[i%stride]) < 1e-6)
  })).map(clip=>clip.name)
  return {binary: new Uint8Array(binary).toBase64(), clips: animations.map(a => a.name), poses, stats}
}

const size = 224
export function preview(index) {
  if (!renderer) {
    renderer = new T.WebGLRenderer({alpha:true, antialias:true})
    renderer.setSize(size, size)
  }
  const {scene: actor, animations} = model
  const stage = new T.Scene(), clip = animations[index]
  const sun = new T.DirectionalLight(0xffeed3, 2.45)
  sun.position.set(-2,4,3)
  const rim = new T.DirectionalLight(0x98eaff, 2.3)
  rim.position.set(1,2,-4)
  stage.add(actor, new T.HemisphereLight(0xf2f8ff, 0xb6bfec, 1.45), sun, rim)

  const pose = clip.duration <= 0 || /_Pose$/.test(clip.name)
  const frames = pose ? 1 : Math.max(5, Math.min(16, Math.round(clip.duration*12)))
  const cols = Math.min(frames, 4)
  const fps = pose ? 1 : Math.min(30, Math.max(1, Math.round(frames/clip.duration)))
  const sheet = document.createElement('canvas')
  sheet.width = size*cols
  sheet.height = size*Math.ceil(frames/cols)
  const ctx = sheet.getContext('2d')
  const mixer = new T.AnimationMixer(actor), action = mixer.clipAction(clip)
  action.setLoop(T.LoopOnce, 1)
  action.clampWhenFinished = true
  action.play()
  // The two spawn clips start at zero scale. Keep their original timing in
  // the GLB, sampling from the first legible pose for the small atlas.
  const start = /^Spawn_(Air|Ground)$/.test(clip.name) ? 0.125 : 0
  function sample(i) {
    mixer.setTime(start ? clip.duration * (start + (1 - start) * i / frames) : clip.duration * i / frames)
    actor.updateMatrixWorld(true)
  }
  // Measure all sampled skinned vertices in camera space for a stable frame.
  const camera = new T.OrthographicCamera(-1,1,1,-1,0.01,1000)
  const eye = new T.Vector3(0.78,0.24,1).normalize()
  camera.position.copy(eye)
  camera.lookAt(0,0,0)
  const inverse = camera.quaternion.clone().invert()
  const box = new T.Box3(), p = new T.Vector3()
  const meshes = objects(actor).filter(o => o.isMesh)
  for (let i=0; i<frames; i++) {
    sample(i)
    for (const mesh of meshes) {
      for (let j=0; j<mesh.geometry.attributes.position.count; j++) {
        box.expandByPoint(mesh.getVertexPosition(j,p).applyMatrix4(mesh.matrixWorld).applyQuaternion(inverse))
      }
    }
  }
  const span = box.getSize(p)
  check(span.x > 0 && span.y > 0 && Number.isFinite(span.length()), clip.name + ' empty')
  camera.zoom = 1.78 / Math.max(span.x,span.y)
  camera.position.copy(box.getCenter(p).applyQuaternion(camera.quaternion)).addScaledVector(eye,Math.max(10,span.z))
  camera.updateProjectionMatrix()
  for (let i=0; i<frames; i++) {
    sample(i)
    renderer.render(stage,camera)
    ctx.drawImage(renderer.domElement,(i%cols)*size,Math.floor(i/cols)*size)
  }
  mixer.stopAllAction()
  mixer.uncacheRoot(actor)
  stage.remove(actor)
  return {frames, cols, fps, png:sheet.toDataURL('image/png').split(',')[1]}
}
