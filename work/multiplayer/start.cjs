'use strict'
const {spawn, execFileSync} = require('node:child_process')
const {createInterface} = require('node:readline')
const {join} = require('node:path')

module.exports = async function start(t) {
  const {target_directory} = JSON.parse(execFileSync('cargo', ['metadata','--locked','--format-version=1','--no-deps']))
  const file = 'thinkbeyond-multiplayer' + (process.platform === 'win32' ? '.exe' : '')
  const server = spawn(join(target_directory,'debug',file), ['--port','0'], {windowsHide:true,stdio:['ignore','pipe','ignore']})
  t.after(() => server.kill())
  return new Promise((resolve,reject) => {
    const timer = setTimeout(()=>reject(new Error('联机服务未能启动')), 10000)
    timer.unref()
    server.on('error', reject)
    server.on('exit', () => reject(new Error('联机服务提前退出')))
    createInterface({input:server.stdout}).on('line', line => {
      const origin = line.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
      if (origin) {
        clearTimeout(timer)
        resolve(origin)
      }
    })
  })
}
