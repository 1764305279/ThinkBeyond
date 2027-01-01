import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { clothPanel, foldField } from './cloth.mjs'

const fold = { from: [0.9, 0.4], to: [0.1, 0.6], height: -0.012, width: 0.04 }

test('a short crease crossing the sleeve seam stops at its endpoints', () => {
  const f = foldField([fold], true)
  assert.ok(Math.abs(f(0, 0.5) - fold.height) < 1e-9)
  assert.equal(f(0, 0.5), f(1, 0.5))
  assert.equal(f(0.5, 0.5), 0)
  assert.equal(f(0, 0.2), 0)
  assert.equal(f(...fold.from), 0)
  assert.equal(f(...fold.to), 0)
})

test('curved folds, opposing strokes and invalid input', () => {
  const arc = { ...fold, from: [0, 0], to: [1, 0], bend: 0.2 }
  assert.equal(foldField([arc])(0.5, 0), 0)
  assert.equal(foldField([arc])(0.5, 0.2), fold.height)
  assert.equal(foldField([arc, { ...arc, height: -arc.height }])(0.5, 0.2), 0)
  assert.throws(() => foldField([{ ...fold, width: 0 }]), RangeError)
  assert.throws(() => foldField([{ ...fold, to: fold.from }]), RangeError)
})

test('panel orientation, indexing and sample validation', () => {
  const pattern = { columns: 2, rows: 3, position: (u, v) => new Vector3(u, v, 0) }
  const patch = clothPanel(pattern)
  assert.equal(patch.index.count, 36)
  assert.equal(patch.attributes.position.count, 12)
  assert.equal(patch.attributes.normal.getZ(0), 1)
  assert.equal(clothPanel({ ...pattern, reverse: true }).attributes.normal.getZ(0), -1)
  assert.throws(() => clothPanel({ ...pattern, rows: 1.5 }), RangeError)
  assert.throws(() => clothPanel({ ...pattern, position: () => new Vector3(NaN, 0, 0) }), RangeError)
})

test('wrapped seam matches positions and smooth normals, preserving distinct UVs', () => {
  const { attributes } = clothPanel({
    columns: 16, rows: 4, wrap: true,
    position: (u, v) => new Vector3(Math.cos(6.283 * u), v, Math.sin(6.283 * u))
  })
  for (let start = 0; start < 85; start += 17) {
    for (const attr of [attributes.position, attributes.normal]) {
      const a = new Vector3().fromBufferAttribute(attr, start)
      const b = new Vector3().fromBufferAttribute(attr, start + 16)
      assert.deepEqual(a, b)
      assert.ok(Math.abs(a.length() - (attr === attributes.normal ? 1 : Math.hypot(1, start / 68))) < 1e-6)
    }
    assert.equal(attributes.uv.getX(start), 0)
    assert.equal(attributes.uv.getX(start + 16), 1)
  }
})
