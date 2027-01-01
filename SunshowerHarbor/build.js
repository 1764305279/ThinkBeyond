import {build} from 'esbuild';
import {writeFile,readFile} from 'node:fs/promises';
export async function bundle(check=false){
 let res=await build({entryPoints:['main.js'],bundle:true,minify:true,write:false,format:'iife',target:'es2020',legalComments:'none',define:{__PROOF__:String(check)}});
 const script=res.outputFiles[0].text.replaceAll(/<\/script/gi,'<\\/script');
 const license=await readFile('node_modules/three/LICENSE','utf8');
 return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><title>汐音港 · 太阳雨中的小渔港堤岸</title><style>*{margin:0}html,body,canvas{display:block;width:100%;height:100%;overflow:hidden;touch-action:none;background:#e7f5f5}canvas{cursor:grab;outline:none}canvas:active{cursor:grabbing}</style><body><canvas aria-label="太阳雨中的汐音港微缩立体景观"></canvas><!--${license}--><script>${script}</script></body></html>`;
}
if(process.argv[1]?.endsWith('build.js')){const html=await bundle();await writeFile('汐音港.html',html);console.log('Offline bundle',Buffer.byteLength(html))}
