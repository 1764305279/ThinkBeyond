'use strict'
// Build an offline test APK with the installed Android SDK. No network or release signing needed.
const fs=require('node:fs')
const path=require('node:path')
const {execFileSync}=require('node:child_process')
const {randomBytes}=require('node:crypto')
const sharp=require('sharp')
const root=path.resolve(__dirname,'..')
const sdk=process.env.ANDROID_HOME||process.env.ANDROID_SDK_ROOT
const tools=process.env.ANDROID_BUILD_TOOLS||path.resolve(sdk||'.','build-tools','35.0.0')
const api=process.env.ANDROID_PLATFORM_JAR||path.resolve(sdk||'.','platforms','android-35','android.jar')
const tool=name=>path.join(tools,name+(process.platform==='win32'?'.exe':''))
const run=(file,...args)=>execFileSync(file,args,{cwd:root,stdio:'inherit'})
// The APK and the public manifest use the same workflow run as the build number.
function versionManifest(xml,run,desktopVersion){
 if(!run)return xml
 if(!/^[1-9]\d{0,4}$/.test(run)||!/^\d{1,5}\.\d{1,5}\.0$/.test(desktopVersion))throw Error('无效的发布版本')
 const version=desktopVersion.replace(/\.0$/,'.'+run)
 return xml.replace(/android:versionCode="\d+"/,'android:versionCode="'+run+'"')
   .replace(/android:versionName="[^"]+"/,'android:versionName="'+version+'"')
}
async function build(){
 if(!fs.existsSync(api)||!fs.existsSync(tool('aapt2')))throw Error('请安装 Android SDK Platform 35 和 Build Tools 35.0.0，并设置 ANDROID_HOME。')
 const temp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'thinkbeyond-apk-'))
 const tmp=name=>path.join(temp,name)
 const output=path.join(root,'outputs','ThinkBeyond-Player-debug.apk')
 try{
  fs.mkdirSync(tmp('res/drawable'),{recursive:true})
  fs.mkdirSync(tmp('classes'))
  fs.mkdirSync(tmp('assets'))
  fs.copyFileSync(path.join(root,'android/dist/index.html'),tmp('assets/index.html'))
  await sharp(path.join(root,'work/art/ThinkBeyond.svg')).resize(192,192).png().toFile(tmp('res/drawable/icon.png'))
  run(tool('aapt2'),'compile','--dir',tmp('res'),'-o',tmp('res.zip'))
  const xml=fs.readFileSync(path.join(root,'android/AndroidManifest.xml'),'utf8')
  fs.writeFileSync(tmp('AndroidManifest.xml'),versionManifest(xml,process.env.GITHUB_RUN_NUMBER,
    require('../desktop/src-tauri/tauri.conf.json').version))
  run(tool('aapt2'),'link','-I',api,'--manifest',tmp('AndroidManifest.xml'),'-A',tmp('assets'),'-o',tmp('player.apk'),tmp('res.zip'))
  run('javac','--release','8','-encoding','UTF-8','-classpath',api,'-d',tmp('classes'),'android/MainActivity.java')
  run('jar','cf',tmp('code.jar'),'-C',tmp('classes'),'.')
  run('java','-cp',path.join(tools,'lib/d8.jar'),'com.android.tools.r8.D8','--lib',api,'--min-api','26','--output',temp,tmp('code.jar'))
  run('jar','uf',tmp('player.apk'),'-C',temp,'classes.dex')
  run(tool('zipalign'),'-f','4',tmp('player.apk'),tmp('aligned.apk'))
  // An ephemeral identity prevents test keys from entering the project or source archive.
  const env={...process.env,TB_TEST_SIGN:randomBytes(24).toString('hex')}
  const sign=(file,...args)=>execFileSync(file,args,{cwd:temp,env,stdio:'inherit'})
  sign('keytool','-genkeypair','-alias','debug','-keyalg','RSA','-keystore','debug.p12','-dname','CN=ThinkBeyond Test','-validity','365','-storepass:env','TB_TEST_SIGN')
  const signer=path.join(tools,'lib/apksigner.jar')
  sign('java','-jar',signer,'sign','--ks','debug.p12','--ks-pass','env:TB_TEST_SIGN','--v4-signing-enabled','false','--out','signed.apk','aligned.apk')
  run('java','-jar',signer,'verify','--verbose',tmp('signed.apk'))
  run(tool('zipalign'),'-c','4',tmp('signed.apk'))
  fs.copyFileSync(tmp('signed.apk'),output)
  console.log('Verified test APK',path.basename(output))
 }finally{
  fs.rmSync(temp,{recursive:true,force:true})
 }
}
module.exports={versionManifest}
if(require.main===module)build().catch(error=>{console.error(error.message.split('\n')[0]);process.exitCode=1})
