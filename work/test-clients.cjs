'use strict'
const {resolve} = require('node:path')
const {fileURLToPath,pathToFileURL} = require('node:url')
const pcURL = pathToFileURL(resolve('desktop/src-tauri/dist/mobile.html')).href
async function importRelease(p,file) {
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'),p.click('[data-a=openRelease]')])
  await chooser.setFiles(file)
  await p.waitForSelector('#board')
}
async function openPC(p,file=pcURL) {
  // Emulate the Tauri boundary. The unmodified public site is exercised separately.
  await p.addInitScript(()=>{window.__TAURI__ ??= {core:{invoke:async()=>null}}})
  await p.goto(pcURL)
  if(file!==pcURL)await importRelease(p,file.startsWith('file:')?fileURLToPath(file):file)
}
async function openAndroid(p) {
  const url='https://appassets.androidplatform.net/index.html'
  await p.route(url,route=>route.fulfill({path:resolve('android/dist/index.html'),contentType:'text/html; charset=utf-8'}))
  await p.goto(url)
}
module.exports={pcURL,openPC,openAndroid,importRelease}
