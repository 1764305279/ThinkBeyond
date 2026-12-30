const fs=require('node:fs'), path=require('node:path')
function read(f){return fs.readFileSync(path.join(__dirname,'src',f),'utf8')}
let art={}
for(let k of ['hero','sky','wood','neon','sea']) art[k]='data:image/webp;base64,'+fs.readFileSync(path.join(__dirname,'art',k+'.webp')).toString('base64')
const src=['core.js','game.js','app.js','actions.js'].map(read).join('\n')
new Function('art',src)
const html=read('index.html').replace('/*__STYLE__*/',()=>read('style.css')+read('studio.css')).replace('/*__ART__*/{}',()=>JSON.stringify(art)).replace('/*__SOURCE__*/',()=>src)
const out=process.argv[2]||path.join(__dirname,'WeftArc.html')
fs.writeFileSync(out,html)
console.log('Built',path.basename(out),html.length)
