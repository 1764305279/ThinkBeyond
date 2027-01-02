'use strict'

// Mirror validUpdateAssetSize (github.php) and validUpdateEntrySize (updates.php).
const mib = 1024 ** 2
const pages = new Set(['outputs/ThinkBeyond.html', 'outputs/ThinkBeyond-Service.html'])

function checkDownload(size) {
  if (!Number.isSafeInteger(size) || size < 1) throw Error('Admin archive size invalid')
  if (size > 96 * mib) throw Error('Admin archive too large for updater')
}

function checkEntry(name, size, total) {
  if (!Number.isSafeInteger(size) || size < 1 || size > (pages.has(name) ? 64 : 16) * mib || total > 160 * mib) {
    throw Error('Admin content too large for updater: ' + name)
  }
}

module.exports = {checkDownload, checkEntry}
