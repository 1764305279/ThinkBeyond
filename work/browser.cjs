'use strict'
const {existsSync} = require('node:fs')
const {join} = require('node:path')
const {chromium} = require('playwright')

// An explicit executable takes precedence. Otherwise prefer managed Chromium,
// falling back to an existing Windows browser for offline development.
module.exports = function launchBrowser() {
  const candidates = [chromium.executablePath()]
  if (process.platform === 'win32') {
    for (const root of [process.env['ProgramFiles(x86)'], process.env.ProgramFiles]) {
      if (!root) continue
      candidates.push(join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe'))
      candidates.push(join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'))
    }
  }
  const executablePath = process.env.EDGE_PATH || candidates.find(p => existsSync(p))
  return chromium.launch({executablePath, headless: true})
}
