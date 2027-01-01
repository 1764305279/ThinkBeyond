'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {createHash} = require('node:crypto')

// Local bakes are optional. Never embed an unregistered or stale model in the editor.
module.exports = function availableModels() {
  const extra = require('./mapsynth.json').filter(({file,sha256}) => {
    const src = path.join(__dirname,'generated',file)
    if (!fs.existsSync(src)) return false
    if (fs.statSync(src).size > 1024*1024 ||
        createHash('sha256').update(fs.readFileSync(src)).digest('hex') !== sha256) {
      throw new Error(file+' 与材质清单不符，请用匹配的 MapSynth 版本重新生成。')
    }
    return true
  })
  return [...require('./catalog.json'), ...extra]
}
