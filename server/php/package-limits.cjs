'use strict'

// Mirror the PHP updater. Only the two bundled pages need the higher limit.
const mib = 1024 ** 2
const pages = new Set(['outputs/ThinkBeyond.html', 'outputs/ThinkBeyond-Service.html'])

function checkDownload(size) {
  if (size > 64 * mib) throw Error('Admin archive too large for updater')
}

function checkEntry(name, size, total) {
  if (size > (pages.has(name) ? 64 : 16) * mib || total > 160 * mib) {
    throw Error('Admin content too large for updater: ' + name)
  }
}

module.exports = {checkDownload, checkEntry}
