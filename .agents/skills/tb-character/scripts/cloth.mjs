import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three'

// Each stroke follows the shortest path across a cylindrical seam when wrap is true.
// Coordinates are pattern UVs. Height uses the same unit as the garment.
export function foldField(strokes, wrap = false) {
  const periodic = d => wrap ? d - Math.round(d) : d
  const folds = strokes.map(({ from: [u, v], to: [s, t], width, height, bend = 0 }) => {
    const x = periodic(s - u), y = t - v, length = Math.hypot(x, y)
    if (![u, v, length, width, height, bend].every(Number.isFinite) || width <= 0 || !length) {
      throw new RangeError('Invalid fold')
    }
    return { u, v, length, a: x / length, b: y / length, width, height, bend }
  })
  return (u, v) => {
    let offset = 0
    for (const f of folds) {
      const x = periodic(u - f.u), y = v - f.v
      const t = (x * f.a + y * f.b) / f.length
      if (t <= Number.EPSILON || t >= 1 - Number.EPSILON) continue
      const envelope = 4 * t * (1 - t)
      const d = (y * f.a - x * f.b - f.bend * envelope) / f.width
      if (Math.abs(d) < 1) offset += f.height * envelope ** 2 * (1 - d * d) ** 2
    }
    return offset
  }
}

// Sample a cut panel including both boundaries. Position must return a Vector3.
// Reversing the winding lets left and right patterns keep the same UV convention.
export function clothPanel({ columns, rows, position, reverse = false, wrap = false }) {
  if (![columns, rows].every(n => Number.isSafeInteger(n) && n > 0) ||
      (wrap && columns < 3)) throw new RangeError('Invalid panel resolution')
  const points = [], uv = [], triangles = []
  const stride = columns + 1
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= columns; i++) {
      const u = i / columns, v = j / rows
      const p = position(wrap && i === columns ? 0 : u, v)
      if (![p.x, p.y, p.z].every(Number.isFinite)) throw new RangeError('Invalid panel point')
      points.push(p.x, p.y, p.z)
      uv.push(u, v)
      if (i === columns || j === rows) continue
      const a = j * stride + i, b = a + 1, c = a + stride, d = c + 1
      if (reverse) triangles.push(a, c, b, b, c, d)
      else triangles.push(a, b, c, b, d, c)
    }
  }
  const mesh = new BufferGeometry()
  mesh.setAttribute('position', new Float32BufferAttribute(points, 3))
  mesh.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  mesh.setIndex(triangles)
  mesh.computeVertexNormals()
  if (wrap) {
    const normal = mesh.attributes.normal
    for (let i = 0; i < normal.count; i += stride) {
      const sum = new Vector3().fromBufferAttribute(normal, i)
        .add(new Vector3().fromBufferAttribute(normal, i + columns)).normalize()
      normal.setXYZ(i, sum.x, sum.y, sum.z)
      normal.setXYZ(i + columns, sum.x, sum.y, sum.z)
    }
  }
  return mesh
}
