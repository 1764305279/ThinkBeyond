'use strict'
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const {builtInGames} = require('../work/src/catalog.js')
const {arcadeSeeds} = require('../work/src/arcade.js')

function loadEngine(html) {
  const wasm = html.match(/const weft = createWeft\('([A-Za-z0-9+/=]+)'\)/)?.[1]
  if (!wasm) throw Error('请先构建创作台。')
  const bridge = readFileSync(join(__dirname,'../work/src/bridge.js'),'utf8')
  return new Function(bridge.replace('/*__WASM__*/', () => wasm) + '\nreturn weft')()
}
function editions(engine) {
  const games = [...Object.values(builtInGames(engine)).flat(), ...arcadeSeeds]
  for (const game of games) {
    if (!game.cfg || engine.validate(game.cfg)) throw Error('无效的游戏版本 '+game.id)
  }
  return Object.fromEntries(games.map(game => [game.id,game]))
}
module.exports = {editions,loadEngine}
