function sportsPage(engine, factory, template) {
  window.addEventListener('click', event => {
    const action = event.target.closest?.('button')?.dataset.a
    if (action !== 'physics' && action !== 'create') return
    const input = document.querySelector('.composeArea #idea')
    if (event.defaultPrevented || (!input && action !== 'physics')) return
    const text = input?.value.trim() || ''
    const sport = engine.mentionsPhysics(text)
    if (!sport && action !== 'physics') return
    event.preventDefault()
    event.stopImmediatePropagation()
    const tab = window.open('about:blank', '_blank')
    if (!tab) {
      const message = '请允许打开新的创作窗口，或打开 ThinkBeyond-Physics.html。'
      const error = document.getElementById('err')
      if (error) error.textContent = message
      else toast(message)
      return
    }
    tab.opener = null
    const boot = 'const weft = (' + factory.toString() + ')(' + JSON.stringify(engine.moduleSource()) + ');'
    const doc = tab.document
    doc.open()
    doc.write(template.replace('/*ENGINE*/', () => boot))
    doc.close()
    if (sport) {
      doc.getElementById('request').value = text
      doc.getElementById('create').requestSubmit()
    }
  }, true)
}
