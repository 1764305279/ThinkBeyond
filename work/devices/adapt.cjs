'use strict'
const fs = require('node:fs')
const path = require('node:path')

// Each stylesheet travels only with its standalone game. Apply the few
// input changes at a checked source anchor, before writing any artifact.
function adapt(id, html) {
  function change(before, after) {
    const i = html.indexOf(before)
    if (i<0 || i!==html.lastIndexOf(before)) throw Error(id+' source changed near '+before)
    html=html.replace(before,()=>after)
  }
  if (id==='SnackHeist') {
    // Keep the world-to-canvas transform and pointer conversion in sync.
    const rotate='(orientation:portrait) and (pointer:coarse)'
    change('@media (orientation:portrait) {','@media '+rotate+' {')
    change("matchMedia('(orientation:portrait)')","matchMedia('"+rotate+"')")
    change("window.addEventListener('blur',stopKeys)", "window.addEventListener('blur',stopKeys)\nwindow.addEventListener('resize',stopKeys)")
  }
  if (id==='Hotpot') {
    change('function buttons(){', `function buttons(){
  main.dataset.screen=scene`)
    change("window.addEventListener('blur',()=>{silenceInputs();", `window.addEventListener('resize',silenceInputs)
window.addEventListener('blur',()=>{silenceInputs();`)
  }
  if (id==='Chick') change("window.addEventListener('resize',()=>drawSky($('sky')))",
    "window.addEventListener('resize',()=>{drag=goal=null;keys.clear();drawSky($('sky'))})")
  if (id==='Cloud') change("window.addEventListener('resize',resize)",
    "window.addEventListener('resize',()=>{clearInput();resize()})")
  const styles = ['common',id].map(name=>fs.readFileSync(path.join(__dirname,name+'.css'),'utf8'))
  change('</style>', '\n'+styles.join('\n')+'</style>')
  return html
}
module.exports={adapt}
