'use strict'

// Keep the hosted download control and service code out of offline exports.
module.exports = function editorPage(html, read) {
  const offline = read('work/src/service.js')
  if (!html.includes(offline) || !html.includes('</style>')) throw new Error('请先构建最新的思无界离线版')
  const link = '<a class="downloadLink" href="/download" aria-label="下载客户端">下载</a>'
  return html.replace(offline, () => read('server/editor.js') + '\nconst webClientLink=' + JSON.stringify(link) + ';\n')
    .replace('</style>', () => read('server/editor.css') + '</style>')
    .replace('<html lang="zh-CN">', '<html lang="zh-CN" data-service="yes">')
}
