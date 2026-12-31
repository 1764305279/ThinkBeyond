import {BufferGeometry, Color, Float32BufferAttribute} from 'three'

const canvas = '#fff1ca'
const brass = '#ffbf4d'
const timber = '#854735'
const navy = '#244863'

// The shared GLB material is single-sided. Thin cloth gets a reverse face
// with its own winding and normal so both sides survive back-face culling.
function panel(model, color, points, cloth = false) {
  const triangles = []
  for (let i = 2; i < points.length; i++) {
    triangles.push(...points[0], ...points[i - 1], ...points[i])
    if (cloth) triangles.push(...points[0], ...points[i], ...points[i - 1])
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(triangles, 3))
  model.add(geometry, color, [0, 0, 0])
}

function hull(model, color) {
  // From the transom to the bow, each station sets X, half-beam and sheer.
  const stations = [[-1.32, .36, .065], [-.97, .51, .024], [-.5, .55, 0],
    [.29, .55, 0], [.88, .4, .056]]
  const outline = [...stations, [1.48, 0, .164],
    ...stations.slice().reverse().map(([x, z, rise]) => [x, -z, rise])]
  const ring = (height, scale) => outline.map(([x, z, rise]) =>
    [x * scale, height + rise * height / .45, z * scale])
  let lower = ring(0, .73)
  for (const [height, scale, paint] of [
    [.1, .86, color], [.147, .9, canvas], [.355, .972, navy],
    [.398, .986, brass], [.45, 1, timber]
  ]) {
    const upper = ring(height, scale)
    for (let i = 0; i < lower.length; i++) {
      const next = (i + 1) % lower.length
      panel(model, paint, [lower[i], lower[next], upper[next], upper[i]])
    }
    lower = upper
  }
  panel(model, navy, ring(0, .73).reverse())
  for (let i = 0; i < lower.length; i++) {
    panel(model, '#db9556', [[0, .45, 0], lower[i], lower[(i + 1) % lower.length]])
  }
  for (const side of [-1, 1]) {
    for (const x of [-.37, .09]) {
      const axis = [Math.PI / 2, 0, 0]
      model.drum(brass, [x, .255, side * .513], .088, .088, .066, 10, axis)
      model.drum('#60cee0', [x, .255, side * .548], .06, .06, .014, 10, axis)
    }
  }
  model.box(timber, [-.83, .526, 0], [.263, .098, .862])
  model.box('#f8bf75', [-.83, .59, 0], [.292, .043, .887])
}

// A triangular cut with horizontal seams. The outer corners meet the rigging,
// while the full middle bows out in the wind. Taper to a single vertex at top.
function sail(model, color, side, width, bottom, height) {
  const point = (u, v) => [
    .054 * side + side * width * u * (1 - v),
    bottom + height * v + .033 * u * (1 - v),
    .21 * Math.sin(Math.PI * u) * (1 - v) + .055 * u * Math.sin(Math.PI * v)
  ]
  const bands = side < 0 ? [color, canvas, canvas, color, color, canvas, color]
    : [canvas, color, canvas, canvas, canvas, color, canvas]
  for (let row = 0; row < bands.length; row++) {
    const v = row / bands.length, top = (row + 1) / bands.length
    for (let col = 0; col < 5; col++) {
      const u = col / 5, end = (col + 1) / 5
      const cut = [point(u, v), point(end, v), point(end, top)]
      if (top < 1) cut.push(point(u, top))
      panel(model, bands[row], cut, true)
    }
  }
}

export function sailboat(model, color) {
  hull(model, color)
  model.drum(timber, [0, 1.56, 0], .032, .053, 2.26, 8)
  model.drum(brass, [0, .52, 0], .086, .102, .15, 8)
  model.drum(timber, [-.575, .687, 0], .032, .032, 1.21, 8, [0, 0, Math.PI / 2])
  for (const x of [-1.26, 1.41]) {
    const y = x < 0 ? .5 : .59
    const rise = 2.446 - y
    model.drum('#84594b', [x / 2, y + rise / 2, 0], .013, .013,
      Math.hypot(x, rise), 5, [0, 0, Math.atan2(x, rise)])
  }
  sail(model, color, -1, 1.05, .72, 1.67)
  sail(model, color, 1, 1.078, .802, 1.415)
  model.gem(brass, [0, 2.693, 0], [.068, .062, .068])
  panel(model, color, [[0, 2.65, 0], [-.285, 2.62, .067], [-.285, 2.438, .067], [0, 2.422, 0]], true)
  panel(model, brass, [[-.285, 2.62, .067], [-.613, 2.575, -.035], [-.285, 2.438, .067]], true)
}

export function pier(model, color) {
  const wood = new Color(color)
  const piling = wood.clone().multiplyScalar(.48)
  const boards = [.95, 1.18, .84, 1.06, .92].map(t => wood.clone().multiplyScalar(t))
  for (const x of [-.51, .51]) model.box(piling, [x, .056, 0], [.144, .112, 2.97])
  for (let i = 0; i < 12; i++) {
    const z = i / 4 - 1.375
    model.box(boards[i % boards.length], [0, .156, z], [1.65 - (i % 3) * .022, .088, .238])
    for (const x of [-.51, .51]) {
      panel(model, navy, [[x - .016, .202, z], [x, .202, z + .016],
        [x + .016, .202, z], [x, .202, z - .016]])
    }
  }
  for (const x of [-.736, .736]) {
    for (const z of [-1.32, 0, 1.32]) {
      model.drum(piling, [x, .347, z], .088, .101, .694, 8)
      model.drum(brass, [x, .649, z], .097, .097, .043, 8)
      model.drum(boards[1], [x, .696, z], .074, .074, .011, 8)
      for (const y of [.527, .569]) model.drum(canvas, [x, y, z], .103, .103, .038, 8)
    }
    for (const start of [-1.32, 0]) {
      const sag = u => .55 - .54 * u * (1 - u)
      for (let i = 0; i < 5; i++) {
        const a = sag(i / 5), b = sag((i + 1) / 5)
        const step = 1.32 / 5
        model.drum(canvas, [x, (a + b) / 2, start + (i + .5) * step],
          .022, .022, Math.hypot(step, b - a) + .009, 5, [Math.atan2(step, b - a), 0, 0])
      }
    }
  }
}
