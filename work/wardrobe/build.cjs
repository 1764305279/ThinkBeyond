'use strict'
const fs = require('node:fs')
const path = require('node:path')
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8')

exports.name = 'ThinkBeyond-Wardrobe.html'
exports.build = () => {
  // Preserve the development page's defer order once the DOM is ready.
  const scripts = []
  const html = read('index.html')
    .replace(/<link rel="stylesheet" href="([\w-]+\.css)">/g,
      (_, file) => '<style>' + read(file) + '</style>')
    .replace(/<script defer src="([\w-]+\.js)"><\/script>/g, (_, file) => {
      const source = read(file)
      if (/<\/script/i.test(source)) throw new Error('Unexpected inline script terminator in ' + file)
      new Function(source)
      scripts.push('<script>\n' + source + '\n</script>')
      return ''
    })
  return html.replace('</body>', () => scripts.join('\n') + '\n</body>')
}
