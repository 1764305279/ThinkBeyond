import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3 } from "three";
import { lockGeometry } from "./locks.mjs";

const strand = [
  { at: [0, 0.2, 0], left: 0, depth: 0 },
  { at: [0, 0.1, 0], left: 0.03, right: 0.02, depth: 0.01 },
  { at: [0, 0, 0], left: 0, depth: 0 },
];
function at(attribute, i) {
  return new Vector3().fromBufferAttribute(attribute, i);
}

test("pointed endpoints, asymmetric profile and outward orientation", () => {
  const geometry = lockGeometry(strand, { steps: 2, facets: 4 });
  const { position, normal, uv } = geometry.attributes;
  assert.equal(position.count, 11);
  assert.equal(geometry.index.count, 3 * 16);
  assert.ok(Math.abs(position.getX(1) + 0.03) < 1e-7);
  assert.ok(Math.abs(position.getX(5) - 0.02) < 1e-7);
  assert.ok(normal.getZ(3) > 0.9);
  assert.ok(normal.getZ(7) < -0.9);
  assert.deepEqual(at(position, 1), at(position, 9));
  assert.deepEqual(at(normal, 1), at(normal, 9));
  assert.equal(uv.getX(1), 0);
  assert.equal(uv.getX(9), 1);
  assert.equal(uv.getY(0), 0);
  assert.equal(uv.getY(10), 1);
});

test("arc length spacing, smooth frame and nondegenerate triangles at a turn", () => {
  const controls = [
    strand[0], { ...strand[1], at: [0, 0.18, 0], left: 0.005, right: 0.005 },
    { ...strand[1], at: [0.01, 0.12, 0.005], twist: 0.5 }, strand[2],
  ];
  const geometry = lockGeometry(controls, { steps: 40, facets: 6, widthAxis: [0, 1, 0] });
  const { position, normal } = geometry.attributes;
  let previous = at(position, 0);
  let width;
  for (let i = 1; i < position.count - 1; i += 13) {
    const a = at(position, i);
    const b = at(position, i + 6);
    const direction = b.clone().sub(a).normalize();
    if (width) assert.ok(direction.dot(width) > 0.85);
    width = direction;
    const center = a.addScaledVector(direction, a.distanceTo(b) * 0.5);
    assert.ok(previous.distanceTo(center) < 0.007);
    previous = center;
  }
  assert.ok(normal.array.every(Number.isFinite));
  const idx = geometry.index.array;
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = Array.from(idx.slice(i, i + 3), k => at(position, k));
    assert.ok(b.sub(a).cross(c.sub(a)).lengthSq() > 0);
  }
});

test("collinear fallback, constant twist and invalid inputs", () => {
  const twisted = strand.map(c => ({ ...c, twist: Math.PI / 2 }));
  const { position } = lockGeometry(twisted, { steps: 4, facets: 4, widthAxis: [0, -1, 0] }).attributes;
  assert.ok(Math.abs(position.getZ(14) - 0.02) < 1e-6);
  assert.throws(() => lockGeometry(strand.slice(0, 2)), RangeError);
  assert.throws(() => lockGeometry(strand, { steps: 0 }), RangeError);
  assert.throws(() => lockGeometry([strand[0], strand[0], strand[2]]), RangeError);
  assert.throws(() => lockGeometry([strand[0], { ...strand[1], depth: -1 }, strand[2]]), RangeError);
  assert.throws(() => lockGeometry(strand, { normal: [1, 2, NaN] }), TypeError);
});
