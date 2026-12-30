'use strict'
const assert = require('node:assert/strict')

// A human-playable solo route, expressed in terms of runs, jumps and waiting.
// Feed only normal controls to the same WASM that is in the delivered page.
module.exports = function runRoute(game, level) {
  let frame = game.step(), who = 0
  const tape = []
  const player = () => frame.players[who]
  const select = i => { who = i }
  function tick(dx = 0, jump = false) {
    const input = who ? [0, false, dx, jump] : [dx, jump, 0, false]
    tape.push(input)
    frame = game.step(1/60, ...input)
    assert.deepEqual(frame.spills, [0, 0], 'dropped player ' + who + ' at ' + frame.time.toFixed(2))
  }
  function wait(check) {
    for (let t = 0; t < 240; t++) {
      if (check() || frame.won) return
      tick()
    }
    throw Error('wait timed out')
  }
  function go(goal, leap = false) {
    const dir = Math.sign(goal - player().x)
    for (let t = 0; t < 130; t++) {
      if (frame.won) return
      const left = (goal - player().x) * dir
      if (t > 0 && left <= 10 && player().grounded && !player().vx) return
      tick(left > 9 ? dir : 0, leap && !t)
    }
    throw Error('missed ' + goal)
  }
  const jump = x => go(x, true)
  function ride(n, sign) {
    wait(() => (frame.trays[n].x - frame.trays[n].origin)*sign >= 53)
  }
  switch (level) {
    case 1:
      go(132); jump(310)
      select(1); go(828); jump(650); jump(482); jump(555)
      select(0); jump(478); jump(405)
      break
    case 2:
      go(173); jump(375); go(570)
      select(1); go(274); go(474); jump(675)
      for (const i of [1, 0]) {
        select(i)
        go(725); jump(861); go(760); jump(615); go(551); jump(412); go(i ? 256 : 146)
      }
      break
    case 3:
      go(153); jump(290)
      select(1); go(807); jump(670)
      select(0); go(262); jump(130)
      select(1); go(698); jump(830); go(773); jump(632); go(398)
      select(0); go(187); jump(328); go(562)
      break
    case 4:
      go(480); jump(480)
      for (const i of [0,1]) {
        select(i)
        const x = p => i ? 960 - p : p
        go(x(392)); ride(1,1); jump(x(250)); ride(1,-1)
        jump(x(92))
      }
      for (const i of [1,0]) {
        select(i)
        go(i ? 813 : 147); jump(i ? 668 : 292); go(i ? 547 : 413)
      }
      break
    case 5:
      go(308); jump(444); jump(645); go(688); jump(820)
      select(1); go(642); jump(440); go(424); jump(255); jump(140)
      go(305); jump(445); go(480); jump(480); jump(644)
      select(0); go(655); jump(535); go(480); jump(316); jump(424)
      select(1); jump(536)
      break
    case 6:
      go(442); jump(640)
      select(1); go(145); jump(341); go(390); jump(555)
      for (const i of [0,1]) {
        select(i)
        go(637); jump(819); jump(877); go(773)
        ride(6,1); jump(642); ride(6,-1); go(501)
        if (!i) jump(398)
        else { jump(303); jump(94) }
      }
      go(137); jump(282); go(302)
      select(0); jump(452)
  }
  assert.ok(frame.won, 'doors ' + JSON.stringify(frame.ready) + ' lit ' + frame.lit + ' at ' +
    frame.players.map(p => [p.x | 0, p.y | 0]))
  assert.deepEqual(frame.stars.map(s => s.taken), [true, true, true], 'stars ' + frame.stars.map(s => +s.taken))
  assert.deepEqual(game.step(0.06, 1, true), frame, 'winning frame freezes')
  return tape
}
