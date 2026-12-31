'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {pathToFileURL} = require('node:url')
const sharp = require('sharp')
const Zip = require('jszip')
const catalog = require('./catalog.cjs')
const {buildSources} = require('./sources-build.cjs')
const {adapt} = require('./adapt.cjs')
const launch = require('../browser.cjs')
const output = path.resolve(__dirname,'../../outputs')
const folder = path.join(output,'ThinkBeyond-Games')
const rootGames = ['Ski','Starfall','Flight','Capy','Fish','Overtime']

async function build() {
  await buildSources(folder,adapt)
  const browser=await launch()
  const zip=new Zip()
  try {
    const context=await browser.newContext({offline:true,locale:'zh-CN',viewport:{width:960,height:540}})
    const studio=await context.newPage()
    await studio.goto(pathToFileURL(path.join(output,'ThinkBeyond.html')).href)
    const cards=[]
    for (const [id,title,group,touch,pc,edition] of catalog) {
      const file='ThinkBeyond-'+id+'.html'
      const dest=path.join(folder,file)
      if (rootGames.includes(id)) fs.copyFileSync(path.join(output,file),dest)
      if (edition) {
        // Export the built-in public snapshot through the normal offline flow.
        const download=studio.waitForEvent('download')
        await studio.evaluate(id=>exportGame(lookup(id)),edition)
        await (await download).saveAs(dest)
      }
      const page=await context.newPage()
      const errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      await page.goto(pathToFileURL(dest).href)
      const target=edition?page.locator('#board'):page.locator('canvas:visible').first()
      await target.waitFor({state:'visible',timeout:6000}).catch(error=>{throw Error(id+' '+error.message)})
      await page.evaluate(()=>document.fonts.ready)
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
      const shot=edition?await target.screenshot():await page.screenshot()
      await page.close()
      if(errors.length)throw Error(id+': '+errors.join(', '))
      const cover=await sharp(shot).resize(624,351,{fit:'cover'}).webp({quality:80}).toBuffer()
      cards.push(`<a href="${file}" data-group="${group}"><img alt="" src="data:image/webp;base64,${cover.toString('base64')}"><span class="title">${title}<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 3v18l15-9z"/></svg></span><span class="meta touch">${touch}</span><span class="meta pc">${pc}</span></a>`)
      zip.file(file,fs.readFileSync(dest))
    }
    const groups=['全部',...new Set(catalog.map(row=>row[2]))]
    const index=fs.readFileSync(path.join(__dirname,'index.html'),'utf8')
      .replace('<!--FILTERS-->',()=>groups.map(g=>'<button>'+g+'</button>').join(''))
      .replace('<!--CARDS-->',()=>cards.join('\n'))
    fs.writeFileSync(path.join(folder,'index.html'),index)
    zip.file('index.html',index)
    const data=await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'})
    await Zip.loadAsync(data,{checkCRC32:true})
    fs.writeFileSync(folder+'.zip',data)
    console.log('Built',cards.length,'offline games and index')
  } finally {await browser.close()}
}
build().catch(e=>{console.error(e);process.exitCode=1})
