// Offline pages shared by the web build, desktop shell, preview and source archive.
module.exports = [
  {dir: 'flight', ...require('./flight/build.cjs'), build: require('./flight/build.cjs').buildFlight},
  {dir: 'overtime', ...require('./overtime/build.cjs'), build: require('./overtime/build.cjs').buildOvertime},
  {dir: 'capy', ...require('./capy/build.cjs'), build: require('./capy/build.cjs').buildCapy},
  {dir: 'cloud', ...require('./cloud/build.cjs'), build: require('./cloud/build.cjs').buildCloud},
  {dir: 'starfall', ...require('./starfall/build.cjs'), build: require('./starfall/build.cjs').buildStarfall},
  {dir: 'sausage', ...require('./sausage/build.cjs'), build: require('./sausage/build.cjs').buildDefense},
  {dir: 'hotpot', ...require('./hotpot/build.cjs'), build: require('./hotpot/build.cjs').buildHotpot},
  {dir: 'village', ...require('./village/build.cjs'), build: require('./village/build.cjs').buildVillage},
  {dir: 'snack', name: 'ThinkBeyond-Snack.html', build: require('./snack/build.cjs')},
  {dir: 'heist', ...require('./heist/build.cjs'), build: require('./heist/build.cjs').buildHeist},
  {dir: 'turtle', ...require('./turtle/build.cjs'), build: require('./turtle/build.cjs').buildTurtle},
  {dir: 'dive', ...require('./dive/build.cjs'), build: require('./dive/build.cjs').buildDive},
]
