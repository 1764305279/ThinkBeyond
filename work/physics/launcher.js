function sportsPage(engine, factory, template) {
  window.addEventListener('click', event => {
    const action = event.target.closest?.('button')?.dataset.a
    if (action !== 'physics' && action !== 'create') return
    const input = document.querySelector('.composeArea #idea')
    if (!input || event.defaultPrevented) return
    const text = input.value.trim()
    const sport = engine.mentionsPhysics(text)
    if (!sport && action !== 'physics') return
    event.preventDefault()
    event.stopImmediatePropagation()
    const tab = window.open('about:blank', '_blank')
    if (!tab) {
      document.getElementById('err').textContent = '请允许打开新的创作窗口，或打开 ThinkBeyond-Physics.html。'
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
