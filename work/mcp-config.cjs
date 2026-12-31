'use strict'

const fs = require('node:fs')
const path = require('node:path')
const {execFileSync} = require('node:child_process')

const root = path.resolve(__dirname, '..')
const {target_directory: target} = JSON.parse(execFileSync('cargo', [
  'metadata', '--locked', '--no-deps', '--format-version', '1'
], {cwd: root}))
const command = path.join(target, 'release', 'thinkbeyond-desktop.exe')
if (!fs.existsSync(command)) {
  throw new Error('请先构建 Windows 发布程序。详见 desktop/MCP.md')
}
const output = path.join(root, 'outputs', 'ThinkBeyond-MCP.json')
const config = {mcpServers: {thinkbeyond: {command, args: ['--mcp']}}}
fs.mkdirSync(path.dirname(output), {recursive: true})
fs.writeFileSync(output, JSON.stringify(config, null, 2) + '\n')
console.log('已生成 outputs/ThinkBeyond-MCP.json')
