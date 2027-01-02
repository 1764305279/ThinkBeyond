'use strict'
const {existsSync} = require('node:fs')
const {join} = require('node:path')
const {chromium} = require('playwright')

// An explicit executable takes precedence. Otherwise prefer managed Chromium,
// falling back to an existing Windows browser for offline development.
module.exports = function launchBrowser({ previewSpki } = {}) {
  const candidates = [chromium.executablePath()]
  if (process.platform === 'win32') {
    for (const root of [process.env['ProgramFiles(x86)'], process.env.ProgramFiles]) {
      if (!root) continue
      candidates.push(join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe'))
      candidates.push(join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'))
    }
  }
  const executablePath = process.env.EDGE_PATH || candidates.find(p => existsSync(p))
  // Chromium checks the Service Worker certificate outside the page context.
  const args = previewSpki ? ['--ignore-certificate-errors-spki-list=' + previewSpki] : []
  return chromium.launch({executablePath, headless: true, args})
}

module.exports.gotoOffline = async function gotoOffline(page, url, options) {
  const context = page.context()
  await context.setOffline(true)
  await page.goto(url, options)
  // Chromium can block requests but reset navigator.onLine on navigation.
  // Apply the matching signal to the loaded document only when needed.
  if (await page.evaluate(() => navigator.onLine)) {
    const session = await context.newCDPSession(page)
    await session.send('Network.enable')
    await session.send('Network.overrideNetworkState', {
      offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0
    })
  }
}
