import {chromium} from 'playwright-core';
import {bundle} from './build.js';
import {writeFile} from 'node:fs/promises';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--allow-file-access-from-files']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 const errors=[];page.on('pageerror',e=>{console.error(e);errors.push(String(e))});page.on('console',m=>{if(m.type()==='error'||m.type()==='warning'){console.log(m.text().slice(0,1200));if(m.type()==='error')errors.push(m.text())}});
 await page.setContent(await bundle(true),{timeout:90000});
 if(errors.length)throw Error('Page error');
 console.log(await page.evaluate(()=>proof.stats()));
 async function image(name,eye,at,tm=3){
  let shot=await page.evaluate(([eye,at,t])=>{if(eye)proof.view(eye,at,t);return proof.shot(t)},[eye,at,tm]);
  await writeFile(name+'.png',Buffer.from(shot.split(',')[1],'base64'));
 }
 await image('预览');
 if(!process.argv.includes('--fast')){
  await image('近景', [9.3,4.6,11.94],[-.63,1.51,1.48]);
  await image('仓库',[1,2.58,-1.72],[-6.33,1.77,-2.17]);
  await image('候船室',[.48,2.15,2.75],[-6.34,1.7,2.24]);
  await image('水下',[19,.52,1],[9.1,-.59,-.57]);
  await image('彩虹',[19,12,28],[2.5,1.51,-3.45],76);
 }
 if(errors.length)throw Error('Rendering issue');
}finally{await browser.close()}
