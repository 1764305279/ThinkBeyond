import {Color} from 'three'

const foam = '#fff7de'
const gold = '#ffbd4b'
const navy = '#253b60'

export function captainHat(model) {
  // Flared white crown, dark visor and a brass anchor on the hatband.
  model.drum(foam, [0, 2.032, -.043], .61, .51, .265, 16, [-.09, 0, 0], .93)
  model.drum('#fffbef', [0, 2.186, -.058], .536, .611, .06, 16, [-.09, 0, 0], .93)
  model.drum(navy, [0, 1.91, 0], .548, .556, .168, 16, null, .95)
  model.drum('#162c4d', [0, 1.808, .37], .493, .5, .055, 16, [.115, 0, 0], .77)
  model.drum(gold, [0, 1.848, 0], .56, .559, .025, 16, null, .953)
  model.drum(navy, [0, 1.969, .527], .131, .131, .047, 12, [Math.PI / 2, 0, 0])
  model.box(gold, [0, 1.971, .562], [.029, .16, .021])
  model.box(gold, [0, 2.009, .563], [.103, .023, .023])
  for (const side of [-1, 1]) {
    model.box(gold, [.041 * side, 1.916, .561], [.105, .026, .023], [0, 0, .52 * side])
    model.gem(gold, [.451 * side, 1.909, .298], [.043, .043, .038])
  }
}

export function sea(model, color) {
  const water = new Color(color)
  const mix = t => water.clone().lerp(new Color('#c3ffea'), t)
  model.drum('#284c73', [0, -.73, 0], 4.14, 3.51, .38, 32)
  model.drum(water.clone().multiplyScalar(.55), [0, -.34, 0], 4.49, 4.14, .4, 32)
  model.drum(mix(.28), [0, -.095, 0], 4.49, 4.49, .09, 32)
  model.drum(color, [0, -.025, 0], 4.47, 4.49, .05, 32)
  // Fixed positions keep glints still across edits. Water stays at Y = 0.
  for (let i = 0; i < 58; i++) {
    const angle = i * 2.4, r = Math.sqrt(i + 1) * .551
    const x = r * Math.cos(angle), z = r * Math.sin(angle)
    const width = .096 + (i % 5) * .05
    model.gem(mix(i % 4 ? .28 : .82), [x, .001, z], [width, .012, .04], [0, .28, 0])
    if (i % 4 === 0) model.gem(mix(.49), [x + .076, .003, z + .085], [width * .51, .01, .033], [0, .28, 0])
  }
}

export function buoy(model, color) {
  model.drum(foam, [0, .012, 0], .417, .436, .022, 12)
  model.drum(color, [0, .11, 0], .317, .262, .22, 12)
  model.drum(foam, [0, .276, 0], .227, .317, .114, 12)
  model.drum(color, [0, .407, 0], .116, .227, .15, 12)
  model.drum(navy, [0, .553, 0], .053, .091, .173, 10)
  model.gem(gold, [0, .664, 0], [.084, .109, .084])
}

export function gull(model, color) {
  model.oval(color, [0, 1.86, 0], [.084, .078, .224], null, 8)
  model.gem(color, [0, 1.929, .161], [.091, .093, .103])
  model.gem(gold, [0, 1.906, .276], [.045, .036, .091])
  for (const side of [-1, 1]) {
    model.gem(color, [.239 * side, 1.983, 0], [.302, .054, .112], [0, 0, .5 * side])
    model.gem(color, [.563 * side, 2.053, -.058], [.226, .044, .078], [0, .29 * side, -.32 * side])
    model.gem(navy, [.746 * side, 1.982, -.121], [.118, .034, .053], [0, .34 * side, -.49 * side])
  }
}
