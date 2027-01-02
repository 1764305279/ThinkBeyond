'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const Zip = require('jszip')
const {bundle,universalRequested} = require('./package.cjs')
const {basename} = require('node:path')

test('package:admin includes a staged second platform and explicit universal builds require both',()=>{
  const args=require('../../package.json').scripts['package:admin'].split(' ')
  const other=process.platform==='win32'?'thinkbeyond-rules':'thinkbeyond-rules.exe'
  assert.equal(universalRequested(args,path=>basename(path)===other),true)
  assert.equal(universalRequested(args,()=>false),false)
  assert.equal(universalRequested(['--universal'],()=>false),true)
  assert.equal(universalRequested([],()=>true),false)
})

function elf(type=3) {
  const image = Buffer.alloc(128)
  image.set([0x7f, 69, 76, 70, 2, 1, 1])
  image.writeUInt16LE(type,16)
  image.writeUInt16LE(62,18)
  image.writeUInt32LE(1,20)
  image.writeBigUInt64LE(120n,24)
  image.writeBigUInt64LE(64n,32)
  image.writeUInt16LE(64,52)
  image.writeUInt16LE(56,54)
  image.writeUInt16LE(1,56)
  image.writeUInt32LE(1,64) // PT_LOAD
  image.writeUInt32LE(5,68)
  image.writeBigUInt64LE(128n,96)
  image.writeBigUInt64LE(128n,104)
  return image
}
function pe() {
  const image = Buffer.alloc(1024)
  image.write('MZ')
  image.writeUInt32LE(64,60)
  image.write('PE',64)
  image.writeUInt16LE(0x8664,68)
  image.writeUInt16LE(1,70)
  image.writeUInt16LE(240,84)
  image.writeUInt16LE(2,86)
  image.writeUInt16LE(0x20b,88)
  image.writeUInt32LE(4096,104)
  const section = 88+240
  image.writeUInt32LE(4096,section+12)
  image.writeUInt32LE(512,section+16)
  image.writeUInt32LE(512,section+20)
  image.writeUInt32LE(0x60000020,section+36)
  return image
}
function pack(linux,windows) {
  return bundle({sha:'a'.repeat(40),revision:1},true,name=>{
    if (name.endsWith('thinkbeyond-rules')) return linux
    if (name.endsWith('thinkbeyond-rules.exe')) return windows
    return Buffer.from('fixture')
  })
}
test('universal package includes x64 ELF (executable or PIE) and PE32+ unchanged',async()=>{
  for (const linux of [elf(2),elf(3)]) {
    const windows = pe()
    const zip = await Zip.loadAsync(await pack(linux,windows))
    for (const name of ['thinkbeyond-rules','thinkbeyond-rules.exe']) {
      assert.equal(zip.file('app/target/release/'+name).unixPermissions & 0o777,0o755)
    }
    for (const name of ['ThinkBeyond.html','ThinkBeyond-Service.html']) {
      assert.equal(await zip.file('app/outputs/'+name).async('string'),'fixture')
    }
    assert.deepEqual(await zip.file('app/target/release/thinkbeyond-rules').async('nodebuffer'),linux)
    assert.deepEqual(await zip.file('app/target/release/thinkbeyond-rules.exe').async('nodebuffer'),windows)
  }
})
test('universal package rejects invalid Linux rules programs',async()=>{
  const arm = elf(), noExec = elf(), badOffset = elf()
  arm.writeUInt16LE(183,18)
  noExec.writeUInt32LE(4,68)
  badOffset.writeBigUInt64LE(0xffffffffffffffffn,32)
  for (const invalid of [pe(),arm,elf(1),noExec,badOffset,elf().subarray(0,4),elf().subarray(0,-1)]) {
    await assert.rejects(pack(invalid,pe()),/x64.*thinkbeyond-rules$/)
  }
})
test('universal package rejects invalid Windows rules programs',async()=>{
  const arm = pe(), dll = pe(), badOffset = pe(), pe32 = pe()
  arm.writeUInt16LE(0xaa64,68)
  dll.writeUInt16LE(0x2002,86)
  badOffset.writeUInt32LE(0xffffffff,60)
  pe32.writeUInt16LE(0x10b,88)
  for (const invalid of [elf(),arm,dll,badOffset,pe32,pe().subarray(0,2),pe().subarray(0,-1)]) {
    await assert.rejects(pack(elf(),invalid),/x64.*thinkbeyond-rules\.exe$/)
  }
})
