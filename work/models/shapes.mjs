import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, Euler,
  Float32BufferAttribute, IcosahedronGeometry, Matrix4, SphereGeometry
} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {captainHat, sea, gull, buoy} from './coast.mjs'
import {sailboat, pier} from './harbor.mjs'

// Geometry is authored Y-up, facing +Z. Each editable object becomes a single
// unindexed mesh with flat normals and linear vertex colours, in world metres.
export class Shapes {
  positions = []
  colors = []

  add(geometry, color, [x, y, z], rotation) {
    if (rotation) geometry.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(...rotation)))
    geometry.translate(x, y, z)
    const vertices = geometry.getAttribute('position')
    const {r, g, b} = new Color(color)
    const count = geometry.index?.count ?? vertices.count
    for (let i = 0; i < count; i++) {
      const index = geometry.index ? geometry.index.getX(i) : i
      this.positions.push(vertices.getX(index), vertices.getY(index), vertices.getZ(index))
      this.colors.push(r, g, b)
    }
    geometry.dispose()
  }

  box(color, center, dimensions, rotation) {
    this.add(new BoxGeometry(...dimensions), color, center, rotation)
  }

  gem(color, center, radii, rotation) {
    this.add(new IcosahedronGeometry(1, 0).scale(...radii), color, center, rotation)
  }

  oval(color, center, radii, rotation, sides = 10) {
    const sphere = new SphereGeometry(1, sides, Math.ceil(sides / 2))
    this.add(sphere.scale(...radii), color, center, rotation)
  }

  drum(color, center, top, bottom, height, sides = 10, rotation, depth = 1) {
    const cylinder = new CylinderGeometry(top, bottom, height, sides)
    this.add(cylinder.scale(1, 1, depth), color, center, rotation)
  }

  finish() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    geometry.computeVertexNormals()
    return geometry
  }
}

const leather = '#874931'
const cocoa = '#4b302e'
const brass = '#ffc955'
const linen = '#fff0bd'
const shade = (color, factor) => new Color(color).multiplyScalar(factor)
const tint = (color, factor) => new Color(color).lerp(new Color('#ffe8a5'), factor)

function outfit(model, {coat, scarf, pants, skin, pack}) {
  model.drum(coat, [0, .76, 0], .305, .35, .51, 12, null, .7)
  model.drum(shade(coat, .65), [0, .535, 0], .358, .36, .069, 12, null, .7)
  model.box(shade(coat, .58), [0, .75, .23], [.019, .4, .03])
  for (const y of [.63, .73, .83]) model.gem(brass, [0, y, .249], [.026, .026, .017])
  for (const side of [-1, 1]) {
    const x = .173 * side
    model.drum(pants, [x, .418, 0], .15, .125, .3)
    model.drum(leather, [x, .202, 0], .155, .143, .22)
    model.drum('#bf7740', [x, .294, 0], .162, .163, .055)
    model.drum(cocoa, [x, .037, .047], .167, .164, .074, 12, null, 1.29)
    model.oval(leather, [x, .105, .083], [.167, .11, .188], null, 8)
    model.box(brass, [x, .215, .146], [.077, .046, .02])

    const tilt = [0, 0, side * .34]
    model.drum(coat, [side * .387, .796, 0], .12, .132, .354, 9, tilt)
    model.drum(tint(coat, .24), [side * .442, .633, 0], .14, .134, .08, 9, tilt)
    model.oval(skin, [side * .47, .544, .016], [.106, .128, .111], tilt, 8)
    model.gem(skin, [side * .422, .549, .09], [.066, .078, .066])
    if (pack) {
      model.box(leather, [x, .844, .18], [.075, .345, .073], [0, 0, .29 * side])
      model.box(brass, [x, .821, .224], [.085, .058, .02], [0, 0, .29 * side])
    }
  }
  if (pack) {
    model.box(leather, [0, .746, -.32], [.549, .492, .288])
    model.box('#bf7740', [0, .845, -.459], [.563, .228, .059])
    model.box(brass, [0, .74, -.5], [.095, .105, .03])
    model.drum('#7dcfc3', [0, .977, -.428], .098, .098, .67, 10, [0, 0, Math.PI / 2])
    for (const x of [-.19, .19]) {
      model.drum(cocoa, [x, .977, -.428], .105, .105, .045, 10, [0, 0, Math.PI / 2])
    }
  }
  model.drum(shade(scarf, .75), [0, 1.008, 0], .362, .329, .117, 12, [0, 0, .04], .9)
  model.drum(scarf, [0, 1.074, 0], .349, .385, .12, 12, [0, 0, -.07], .9)
  model.box(scarf, [-.294, .881, .267], [.135, .355, .056], [.14, 0, -.53])
  model.box(linen, [-.348, .786, .287], [.139, .034, .061], [.14, 0, -.53])
  model.gem(scarf, [-.204, 1.025, .291], [.128, .115, .103])
}

function portrait(model, {skin, hair, hairColor, hat, scarf}) {
  model.oval(skin, [0, 1.535, 0], [.51, .478, .454], null, 16)
  for (const side of [-1, 1]) {
    model.oval(skin, [.486 * side, 1.444, 0], [.085, .107, .081], null, 8)
    model.oval('#2c2030', [.18 * side, 1.468, .414], [.044, .071, .026], null, 8)
    model.gem('#ffffff', [.18 * side - .008, 1.498, .436], [.016, .017, .008])
    model.gem('#f48276', [.27 * side, 1.377, .347], [.073, .035, .022], [.29, .53 * side, 0])
    model.box(hairColor, [.18 * side, 1.597, .419], [.092, .023, .022], [0, .39 * side, -.11 * side])
    model.box('#873f42', [.027 * side, 1.343, .411], [.065, .019, .02], [0, 0, .31 * side])
  }
  if (hair !== 'none') {
    model.oval(hairColor, [0, 1.633, -.115], [.547, .497, .441], null, 12)
    model.oval(hairColor, [0, 1.842, .052], [.48, .289, .372])
    for (const side of [-1, 1]) {
      model.oval(hairColor, [.446 * side, 1.661, .131], [.109, .249, .163], [0, 0, .22 * side], 8)
      model.oval(hairColor, [.303 * side, 1.744, .307], [.188, .103, .121], [0, .54 * side, -.74 * side], 8)
      if (hair === 'bob') {
        model.oval(hairColor, [.426 * side, 1.405, -.07], [.213, .358, .307])
      } else if (hair === 'braid') {
        for (let i = 0; i < 4; i++) {
          const radius = .153 - .013 * i
          model.gem(hairColor, [(.538 + i * .036) * side, 1.404 - i * .135, -.069], [radius, .159, radius])
        }
        model.drum(scarf, [.665 * side, .96, -.069], .12, .114, .071, 8, [0, 0, .21 * side])
      }
    }
    model.oval(hairColor, [-.079, 1.785, .373], [.228, .105, .109], [.25, -.13, .48])
    model.oval(hairColor, [.122, 1.813, .362], [.16, .123, .102], [.26, .25, -.35], 8)
  }
  if (hat === 'cap') {
    model.drum('#d79549', [0, 1.841, 0], .689, .692, .048, 18, null, .91)
    model.drum('#f5c575', [0, 1.885, 0], .534, .695, .054, 18, null, .91)
    model.drum('#f5c575', [0, 2.009, -.035], .408, .54, .309, 14, null, .965)
    model.drum(leather, [0, 1.943, -.035], .518, .545, .088, 14, null, .965)
    model.gem(brass, [0, 1.959, .481], [.086, .083, .035])
    model.gem('#4fc4ae', [.491, 2.079, .077], [.078, .231, .066], [.21, .12, -.52])
    model.gem(linen, [.551, 2.047, .07], [.063, .183, .037], [.3, .12, -.92])
  } else if (hat === 'captain') {
    captainHat(model)
  } else if (hat === 'beanie') {
    model.oval(scarf, [0, 1.864, -.031], [.565, .417, .521], null, 14)
    model.drum(tint(scarf, .14), [0, 1.855, -.033], .588, .586, .157, 16, null, .925)
    model.gem(linen, [0, 2.303, -.062], [.148, .156, .148])
    model.box(linen, [.163, 1.856, .493], [.128, .089, .021], [0, .31, 0])
  }
}

export function explorer(settings) {
  const body = new Shapes()
  const face = new Shapes()
  outfit(body, settings)
  portrait(face, settings)
  // The neck stays fixed as the head size changes. Height includes headwear.
  const torso = body.finish().scale(settings.build, 1, settings.build)
  const head = face.finish().translate(0, -1.04, 0)
  head.scale(settings.head, settings.head, settings.head).translate(0, 1.04, 0)
  const geometry = mergeGeometries([torso, head])
  torso.dispose()
  head.dispose()
  geometry.computeBoundingBox()
  const {min, max} = geometry.boundingBox
  const scale = settings.height / (max.y - min.y)
  return geometry.translate(0, -min.y, 0).scale(scale, scale, scale)
}

export function island(color, surface) {
  const model = new Shapes()
  if (surface === 'sea') {
    sea(model, color)
    return model.finish()
  }
  model.drum('#554454', [0, -.976, 0], 3.94, 2.85, .522, 13)
  model.drum('#93604b', [0, -.568, 0], 4.34, 3.98, .47, 18)
  model.drum(shade(color, .59), [0, -.275, 0], 4.49, 4.28, .316, 24)
  model.drum(color, [0, -.093, 0], 4.38, 4.5, .186, 24)
  // Fixed scatter patterns keep repeated exports and edits reproducible.
  for (let i = 0; i < 17; i++) {
    const angle = i * Math.PI * 2 / 17
    const x = Math.cos(angle), z = Math.sin(angle)
    model.gem(i % 2 ? '#735052' : '#674b52', [3.57 * x, -.836, 3.57 * z],
      [.73, .49 + .087 * (i % 4), .75], [.26, angle, i * .8])
    if (i % 3 === 0) {
      model.gem(shade(color, .78), [4.175 * x, -.34, 4.175 * z], [.46, .357, .467])
    }
  }
  for (let i = 0; i < 41; i++) {
    const angle = 2.4 * i
    const radius = 1.4 + (i * 13 % 23) * .12
    const x = Math.cos(angle) * radius, z = Math.sin(angle) * radius
    model.gem(i % 3 ? tint(color, .17) : shade(color, .84), [x, -.008, z],
      [.18, .021, .104], [0, angle, 0])
    if (radius > 3.1) {
      for (const side of [-1, 1]) {
        model.gem(i % 2 ? '#9fd652' : '#5eb650', [x + side * .043, .083, z],
          [.047, .155, .045], [.24, 0, -.43 * side])
      }
    }
  }
  return model.finish()
}

function pine(model, color) {
  model.drum('#804537', [0, .6, 0], .12, .19, 1.2, 8)
  for (let i = 0; i < 4; i++) {
    const leaf = i < 2 ? shade(color, .65 + i * .35) : tint(color, (i - 1) * .13)
    const radius = .881 - .137 * i
    model.drum(leaf, [0, 1.025 + .469 * i, 0], 0, radius, 1.257, 9, [0, i * .31, 0])
  }
  for (const x of [-.19, .15]) {
    model.gem('#a4cd60', [x, .117, .094], [.156, .226, .161], [.12, x, -x * 3])
  }
}

function cabin(model, color) {
  const timber = '#874638'
  const honey = '#e79955'
  model.box('#77575a', [0, .125, 0], [2.12, .25, 1.91])
  model.box(honey, [0, .877, 0], [2, 1.35, 1.8])
  model.box(honey, [0, 1.512, 0], [1.369, 1.369, 1.775], [0, 0, Math.PI / 4])
  for (const side of [-1, 1]) {
    for (const z of [-.874, .874]) {
      model.box(timber, [side * .952, .897, z], [.132, 1.342, .159])
    }
    model.box(timber, [0, 1.51, side * .886], [2.151, .14, .131])
    model.box(timber, [side * 1.008, .907, 0], [.076, .761, .774])
    for (const z of [-.156, .156]) {
      model.box('#ffd460', [side * 1.053, .907, z], [.053, .561, .239])
    }
    model.box(timber, [side * 1.078, .903, 0], [.045, .058, .637])
    const slope = [0, 0, -side * Math.PI / 4]
    model.box(shade(color, .59), [side * .59, 2.056, 0], [1.773, .166, 2.3], slope)
    for (let i = 0; i < 5; i++) {
      const offset = .146 + .251 * i
      model.box(i % 2 ? color : tint(color, .09), [side * offset, 2.81 - offset, 0],
        [.384, .087, 2.367], slope)
    }
    model.box(linen, [side * .598, 2.037, 1.152], [1.819, .111, .088], slope)
  }
  model.box(tint(color, .23), [0, 2.815, 0], [.18, .15, 2.398])
  model.box('#95605a', [.681, 2.461, -.49], [.33, 1.057, .318])
  model.box('#664955', [.681, 2.976, -.49], [.431, .144, .439])
  model.box(timber, [-.316, .79, .923], [.782, 1.222, .117])
  model.box('#467175', [-.316, .775, .993], [.579, 1.079, .061])
  model.gem(brass, [-.138, .762, 1.041], [.065, .061, .062])
  model.box('#c7804e', [-.316, .115, 1.137], [.962, .229, .353])
  model.box(timber, [.51, .967, .94], [.562, .593, .09])
  model.box('#ffcf57', [.51, .967, .988], [.442, .449, .04])
  model.box(timber, [.51, .967, 1.018], [.049, .467, .055])
  model.box(timber, [.51, .967, 1.018], [.467, .049, .055])
  model.drum(timber, [0, 1.944, .902], .197, .197, .071, 12, [Math.PI / 2, 0, 0])
  model.drum(brass, [0, 1.944, .944], .136, .136, .032, 12, [Math.PI / 2, 0, 0])
}

function rocks(model, color) {
  model.gem(color, [-.082, .329, 0], [.621, .617, .476], [.428, .091, -.32])
  model.gem(tint(color, .23), [.361, .17, .217], [.332, .328, .318], [.342, .73, .12])
  model.gem(shade(color, .74), [-.286, .084, .371], [.172, .158, .196])
}

function campfire(model, color) {
  for (let i = 0; i < 9; i++) {
    const angle = 2 * Math.PI * i / 9
    model.gem(i % 2 ? '#988587' : '#746977', [.517 * Math.cos(angle), .084, .517 * Math.sin(angle)],
      [.201, .162, .204], [i, angle, .4])
  }
  for (let i = 0; i < 3; i++) {
    model.drum(leather, [0, .153 + i * .047, 0], .109, .104, .969, 7, [Math.PI / 2, 0, i * Math.PI / 3])
  }
  model.drum(color, [0, .627, -.048], 0, .326, .935, 7, [.14, 0, -.136])
  model.drum('#ffbe26', [-.071, .565, .096], 0, .272, .635, 6, [.13, .32, .33])
  model.drum('#ffed67', [.051, .481, .208], 0, .168, .462, 5, [.23, .31, -.21])
  for (const x of [-.162, .152, .043]) {
    model.gem(brass, [x, 1.139 + x, 0], [.04, .052, .04])
  }
}

function flowers(model, color) {
  for (const [x, y, z] of [[-.24, .325, .12], [0, .487, -.073], [.251, .376, .056]]) {
    model.drum('#3b864d', [x, y / 2, z], .017, .026, y, 5)
    model.gem('#65aa43', [x + .046, .131, z], [.063, .142, .069], [.183, 0, -.633])
    for (let i = 0; i < 5; i++) {
      const angle = 2 * Math.PI * i / 5
      const dy = .082 * Math.cos(angle)
      model.gem(color, [x + .082 * Math.sin(angle), y + dy, z - dy], [.08, .068, .078])
    }
    model.gem(brass, [x, y + .031, z + .031], [.078, .068, .077])
  }
}

function treasure(model, color) {
  model.box(color, [0, .27, 0], [1.085, .512, .628])
  model.drum(color, [0, .493, 0], .33, .33, 1.089, 12, [0, 0, Math.PI / 2])
  model.box(cocoa, [0, .449, 0], [1.113, .057, .672])
  for (const x of [-.429, .429]) {
    model.drum(brass, [x, .493, 0], .344, .344, .106, 12, [0, 0, Math.PI / 2])
    model.box(brass, [x, .256, 0], [.106, .512, .667])
  }
  model.box(brass, [0, .398, .356], [.214, .198, .06])
  model.gem(cocoa, [0, .398, .393], [.051, .065, .016])
}

function lighthouse(model, color) {
  model.drum('#52617a', [0, .151, 0], .762, .845, .302, 12)
  for (let i = 0; i < 5; i++) {
    const radius = .718 - i * .061
    model.drum(i % 2 ? color : linen, [0, .53 + i * .471, 0], radius - .061, radius, .471, 12)
  }
  model.box('#37465b', [0, .692, .621], [.397, .813, .175])
  model.gem(brass, [.111, .702, .726], [.054, .052, .047])
  model.drum('#37465b', [0, 2.723, 0], .707, .602, .192, 12)
  model.drum('#ffdf75', [0, 3.137, 0], .405, .409, .686, 8)
  for (const x of [-.313, .313]) {
    for (const z of [-.313, .313]) model.box('#37465b', [x, 3.148, z], [.082, .691, .083])
  }
  model.drum(color, [0, 3.674, 0], .061, .665, .493, 12)
  model.gem(brass, [0, 3.946, 0], [.123, .143, .123])
}

const makers = {tree: pine, house: cabin, rock: rocks, fire: campfire, flower: flowers, chest: treasure, beacon: lighthouse,
  sailboat, pier, gull, buoy}

export function prop(type, color) {
  const model = new Shapes()
  makers[type](model, color)
  return model.finish()
}
