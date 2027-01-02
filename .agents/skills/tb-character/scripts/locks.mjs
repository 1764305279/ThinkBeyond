import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Vector3 } from "three";

function direction(a) {
  if (!Array.isArray(a) || a.length !== 3 || !a.every(Number.isFinite)) {
    throw new TypeError("Expected three finite coordinates");
  }
  return new Vector3(...a);
}

function perpendicular(preferred, tangent, normal) {
  const axis = preferred.clone().projectOnPlane(tangent);
  if (axis.lengthSq() < 1e-12) axis.crossVectors(normal, tangent);
  if (axis.lengthSq() < 1e-12) {
    const basis = Math.abs(tangent.x) < 0.8 ? [1, 0, 0] : [0, 1, 0];
    axis.set(...basis).projectOnPlane(tangent);
  }
  return axis.normalize();
}

/**
 * Sweep a closed lens along a centripetal spline. Each control is
 * { at: [x,y,z], left, right = left, depth, twist = 0 } in scene units
 * and radians. Both ends share one vertex each. The width axis points
 * to the right, tangent × width points out. UV.x follows the perimeter
 * (front 0..0.5, underside 0.5..1), UV.y follows arc length root to tip.
 */
export function lockGeometry(controls, {
  widthAxis = [1, 0, 0], normal = [0, 0, 1], steps = 36, facets = 8,
} = {}) {
  if (!Array.isArray(controls) || controls.length < 3) throw new RangeError("Need at least three controls");
  if (!Number.isInteger(steps) || steps < 2 || !Number.isInteger(facets) || facets < 2) {
    throw new RangeError("Need two or more steps and facets");
  }
  const points = [];
  const profiles = controls.map(({ at, left, right = left, depth, twist = 0 }, i) => {
    const point = direction(at);
    if (i && point.distanceToSquared(points[i - 1]) < 1e-16) throw new RangeError("Repeated control");
    points.push(point);
    const end = i === 0 || i === controls.length - 1;
    if (![left, right, depth].every(x => Number.isFinite(x) && (end ? x === 0 : x > 0))
        || !Number.isFinite(twist)) throw new RangeError("Expected positive sections with pointed ends");
    return [left, right, depth, twist];
  });
  const curve = new CatmullRomCurve3(points);
  curve.arcLengthDivisions = Math.max(240, steps * 8);
  const xyz = [], uv = [], triangles = [];
  const row = 2 * facets + 1;
  const fallback = direction(normal);
  let axis = direction(widthAxis);
  function vertex(point, u, v) {
    xyz.push(point.x, point.y, point.z);
    uv.push(u, v);
  }
  function triangle(a, b, c) {
    const p = new Vector3().fromArray(xyz, a * 3);
    const ab = new Vector3().fromArray(xyz, b * 3).sub(p);
    const ac = new Vector3().fromArray(xyz, c * 3).sub(p);
    if (ab.cross(ac).lengthSq() > 0) triangles.push(a, b, c);
  }
  vertex(points[0], 0.25, 0);
  for (let i = 1; i < steps; i++) {
    const v = i / steps;
    const t = curve.getUtoTmapping(v);
    const center = curve.getPoint(t);
    const tangent = curve.getTangent(t);
    if (tangent.lengthSq() < 1e-12) throw new RangeError("Undefined tangent");
    // Transport before twisting so twist angles are absolute, not cumulative.
    const next = perpendicular(axis, tangent, fallback);
    axis = next.dot(axis) < 0 ? next.negate() : next;
    const phase = t * (points.length - 1);
    const j = Math.min(points.length - 2, Math.floor(phase));
    const [left, right, depth, twist] = profiles[j].map((x, k) =>
      x + (profiles[j + 1][k] - x) * (phase - j));
    const width = axis.clone().applyAxisAngle(tangent, twist);
    const face = new Vector3().crossVectors(tangent, width);
    const first = xyz.length / 3;
    for (let k = 0; k < row; k++) {
      const a = 1 - 2 * Math.abs(k / facets - 1);
      const x = a * (a < 0 ? left : right);
      const z = depth * (1 - a * a) * (k <= facets ? 1 : -0.65);
      vertex(center.clone().addScaledVector(width, x).addScaledVector(face, z), k / (row - 1), v);
      if (k === 0) continue;
      const q = first + k;
      if (i === 1) triangle(0, q - 1, q);
      else {
        triangle(q - row - 1, q - 1, q);
        triangle(q - row - 1, q, q - row);
      }
    }
  }
  const tip = xyz.length / 3;
  vertex(points.at(-1), 0.25, 1);
  for (let i = tip - row; i < tip - 1; i++) triangle(i, tip, i + 1);
  const geometry = new BufferGeometry();
  geometry.setIndex(triangles);
  geometry.setAttribute("position", new Float32BufferAttribute(xyz, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  // The UV seam carries a single smooth normal on both copies of the edge.
  const normals = geometry.getAttribute("normal");
  for (let i = 1; i < tip; i += row) {
    const a = new Vector3().fromBufferAttribute(normals, i);
    const b = new Vector3().fromBufferAttribute(normals, i + row - 1);
    a.add(b).normalize();
    normals.setXYZ(i, a.x, a.y, a.z);
    normals.setXYZ(i + row - 1, a.x, a.y, a.z);
  }
  return geometry;
}
