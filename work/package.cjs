const fs=require('node:fs'),path=require('node:path'),Zip=require('jszip'),{execFileSync}=require('node:child_process'),sharp=require('sharp')
;(async()=>{
const zip=new Zip(),root='work/',z='outputs/WeftArc-Source.zip'
zip.file('README.md',fs.readFileSync(root+'README.md'))
zip.folder('outputs')
const files=['build.cjs','board.cjs','book.cjs','check.cjs','edge.cjs','layout.cjs','normalize.py','review.html']
for(const d of ['src','art','shots','print-images']){
 for(const f of fs.readdirSync(root+d)){
  if(d==='shots'&&(!f.endsWith('.png')||f.endsWith('-sm.png')))continue
  files.push(d+'/'+f)
 }
}
const mark=fs.readFileSync(root+'src/core.js','utf8').split('const mark=`')[1].split('`')[0].replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" ')
zip.file('work/art/WeftArc.svg',mark)
for(const f of files){
 const buf=fs.readFileSync(root+f)
 if(/\.(js|cjs|py|md|html|css)$/.test(f)&&/(?:[A-Z]:[\\/]Users|\.codex[\\/]|generated_images)/i.test(buf.toString()))throw Error('unexpected path '+f)
 zip.file(root+f,buf)
}
const data=await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE',compressionOptions:{level:6}})
fs.writeFileSync(z,data)
const test=await Zip.loadAsync(fs.readFileSync(z),{checkCRC32:true})
const extract=path.resolve('work','verified-unpack')
for(const [k,obj] of Object.entries(test.files)){
 const dest=path.resolve(extract,k)
 if(!dest.startsWith(extract+path.sep))throw Error('unexpected folder')
 if(obj.dir){fs.mkdirSync(dest,{recursive:true});continue}
 fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,await obj.async('nodebuffer'))
}
execFileSync(process.execPath,['work/build.cjs','outputs/WeftArc.html'],{cwd:extract})
const rebuilt=fs.readFileSync(path.join(extract,'outputs','WeftArc.html'))
if(!rebuilt.equals(fs.readFileSync('outputs/WeftArc.html')))throw Error('rebuild difference')
console.log('Verified archive checksums and byte-identical rebuilt HTML',data.length,'bytes',files.length,'source files')
const meta=await sharp('outputs/WeftArc-UI.png').metadata();console.log('Interface overview',meta.width,meta.height)
})().catch(e=>{console.log(e.message.slice(0,180));process.exitCode=1})
