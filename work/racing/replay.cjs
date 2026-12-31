'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')

const html = readFileSync(join(__dirname, '../../outputs/racing/ThinkBeyond-Racing.html'), 'utf8')
const {wasm, tracks, models} = JSON.parse(html.match(/const bundle=(\{[^\r\n]+\})/)[1])
const engine = new WebAssembly.Instance(new WebAssembly.Module(Buffer.from(wasm, 'base64')), {
  gpu: {init(){}, mesh(){}, draw(){}, view(){}}
}).exports

function send(data) {
  const ptr = engine.prepare(data.length)
  assert.ok(ptr)
  new Uint8Array(engine.memory.buffer, ptr, data.length).set(data)
}

engine.setup()
assert.equal(models.length, 4)
for (const [i, model] of models.entries()) {
  send(Buffer.from(model, 'base64'))
  assert.ok(engine.upload(i))
}

// One character per half-second after the starting lights. Always hold gas.
// ! fires nitro, < and > drift left and right. R is a regular right turn.
// These are recorded inputs only. The release WASM runs the full race.
const runs = [
  '!...>..>.>..<..>>!..>..>....>.>.',
  '!.....<.<.<.>...<!.<<.........<<...>!.<<.',
  '!...>...>.....<...>.>!.>>....<.<..>>....>......>........>..>!..<<.>..>..>!>....<<..>>!...>.....>....'
]
const keys = {'.': 1, '!': 1|32, '<': 1|4|16, '>': 1|8|16, R: 1|8}

function frame(a, b) {
  engine.frame(30, a, b, 1280, 720)
  return JSON.parse(Buffer.from(engine.memory.buffer, engine.output(), engine.size()).toString())
}

function replay(stage, model, first, second) {
  send(Buffer.from(JSON.stringify(tracks[stage])))
  assert.ok(engine.start(stage, second !== undefined, model, (model + 1) % 3))
  for (let i = 0; i < 6; i++) {
    const grid = frame(1, 1)
    assert.equal(grid.countdown, 3 - (i + 1) / 2)
    assert.equal(grid.time, 0)
  }
  for (let i = 0; i < 180; i++) {
    const result = frame(keys[first[i] ?? '.'], second === undefined ? 0 : keys[second[i] ?? '.'])
    if (result.done) {
      assert.deepEqual(frame(2, 2), result)
      engine.leave()
      return result
    }
  }
  assert.fail('No finish within 90 seconds')
}

test('a nitro start and one regular turn qualify all cars in the opening race', () => {
  for (const model of [0, 1, 2]) {
    assert.ok(replay(0, model, '!...RR').won)
  }
})

test('holding the accelerator alone does not clear the final race', () => {
  for (const model of [0, 1, 2]) {
    const result = replay(2, model, '')
    assert.equal(result.won, false)
    assert.ok(result.cars[0].rank > 1)
  }
})

for (const [stage, run] of runs.entries()) {
  test(`career stage ${stage + 1} is winnable with every car`, () => {
    for (const model of [0, 1, 2]) {
      const result = replay(stage, model, run)
      assert.equal(result.cars.length, 4)
      assert.equal(result.cars[0].model, model)
      assert.equal(result.cars[0].lap, [1, 1, 2][stage])
      assert.equal(result.goal, [3, 2, 1][stage])
      assert.ok(result.won)
      assert.equal(result.winner, 0)
    }
  })

  test(`either player can win a one-lap duel on track ${stage + 1}`, () => {
    for (const winner of [0, 1]) {
      const result = replay(stage, 1, winner === 0 ? run : '', winner === 1 ? run : '')
      assert.deepEqual(result.cars.map(car => car.model), [1, 2])
      assert.equal(result.laps, 1)
      assert.equal(result.winner, winner)
      assert.equal(result.time, result.cars[winner].finish)
      assert.ok(result.cars[1 - winner].progress > 0)
    }
  })
}
