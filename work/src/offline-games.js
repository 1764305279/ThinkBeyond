// Keep the editor alive while a bundled game has the keyboard and pointer.
function offlineShelf() {
  if (gift || document.documentElement.hasAttribute('data-service')) return ''
  const entries = JSON.parse(document.getElementById('offlineGames')?.textContent || '[]')
  if (!entries.length) return ''
  return `<section class="wrap featured offlineShelf" aria-labelledby="offlineTitle">
    <div class="sectionHead"><h2 id="offlineTitle">独立游戏</h2></div>
    <div class="offlineList">${entries.map(({title,genre,name,cover}) =>
      `<a href="./${esc(name)}">
        <span class="poster"><img src="${cover}" width="768" height="432" alt="" decoding="async">
          <span class="playDot" aria-hidden="true">${icon('play',19)}</span></span>
        <span class="titleRow"><strong>${esc(title)}</strong><small>${esc(genre)}</small></span>
      </a>`).join('')}</div>
  </section>`
}

document.addEventListener('click', event => {
  const link = event.target.closest?.('.offlineList a')
  if (!link || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  const dialog = document.createElement('dialog')
  const frame = document.createElement('iframe')
  const close = document.createElement('button')
  dialog.className = 'offlinePlayer'
  frame.title = link.querySelector('strong').textContent
  dialog.setAttribute('aria-label', frame.title)
  frame.allow = 'fullscreen'
  frame.src = link.href
  close.type = 'button'
  close.textContent = '返回游戏库'
  close.addEventListener('click', () => dialog.close())
  dialog.addEventListener('close', () => {
    dialog.remove()
    link.focus({preventScroll:true})
  }, {once:true})
  frame.addEventListener('load', () => frame.focus(), {once:true})
  dialog.append(close, frame)
  document.body.append(dialog)
  dialog.showModal()
})
