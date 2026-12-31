(() => {
  'use strict';
  const WD = window.WD ||= {};
  const categories = {上衣:['top'], 下装:['bottom'], 外套:['outer'], 连衣裙:['dress'], 鞋包:['shoes','bag'], 发饰:['hair','ornament']};
  const icon = path => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>';
  const heart = icon('M12 20.6 3.8 12.5C-2.1 6.6 6.2-.8 12 5.6 17.8-.8 26.1 6.6 20.2 12.5Z');
  const hanger = icon('M9 6a3 3 0 1 1 4 2.8Q12 9.2 12 11L2 17q-1 2 1 2h18q2 0 1-2l-10-6');
  const lock = on => icon('M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2M8 10V7a4 4 0 0 1 8 0' + (on?'v3':'') + 'M12 14v3');
  const yes = icon('m5 12 4.5 4.5L19 7');
  WD.mountCloset = (el, store, items) => {
    let tab = '上衣', favoritesOnly = false;
    const tabs = Object.keys(categories);
    el.innerHTML = `<div class="rack-head"><h2>${hanger}我的衣橱</h2>
      <span class="quantity"></span><button id="favorites" aria-pressed="false">${heart}我的收藏</button></div>
      <nav aria-label="服装分类">${tabs.map(k => `<button data-tab="${k}">${k}</button>`).join('')}</nav>
      <div class="rack" tabindex="0" aria-label="可选单品"></div>`;
    const rack = el.querySelector('.rack');
    const fav = el.querySelector('#favorites');
    const titles = new Map();
    function display(state = store.get(), fromStart = false) {
      const {outfit, locked, favorites} = state;
      const visible = items.filter(it => favoritesOnly ? favorites.includes(it.id) : categories[tab].includes(it.slot));
      const scroll = rack.scrollTop;
      const focus = document.activeElement;
      const focusKey = rack.contains(focus) && ['wear','fav','lock'].find(key => focus.dataset[key]);
      el.querySelector('.quantity').textContent = (favoritesOnly ? favorites : items).length + ' 件';
      fav.setAttribute('aria-pressed',favoritesOnly);
      const label = favoritesOnly ? '返回' + tab : '我的收藏';
      fav.lastChild.nodeValue = label;
      fav.setAttribute('aria-label',label);
      fav.title = label;
      for (const btn of el.querySelectorAll('[data-tab]')) {
        btn.setAttribute('aria-pressed',!favoritesOnly && btn.dataset.tab === tab);
      }
      if (!visible.length) {
        rack.innerHTML = '<div class="rack-empty">点单品右上角的爱心，收进收藏夹</div>';
        return;
      }
      rack.innerHTML = visible.map(it => {
        const worn = outfit[it.slot] === it.id;
        const fixed = locked.includes(it.slot);
        const liked = favorites.includes(it.id);
        if (!titles.has(it.id)) titles.set(it.id,WD.svg(it.layers,it.box,it.name));
        return `<article class="garment ${worn ? 'worn' : ''}">
          <button class="wear" data-wear="${it.id}" aria-label="${it.name}" aria-pressed="${worn}">
            <span class="sample">${titles.get(it.id)}</span>
            <span class="garment-name">${it.name}</span>
          </button>
          ${worn ? `<span class="tick" aria-hidden="true">${yes}</span>
            <button data-lock="${it.slot}" class="pin" aria-pressed="${fixed}" aria-label="${fixed?'解锁':'锁定'}${it.name}" title="${fixed?'解锁':'锁定'}${it.name}">${lock(fixed)}</button>` : ''}
          <button data-fav="${it.id}" class="heart" aria-pressed="${liked}" aria-label="${liked?'取消收藏':'收藏'}${it.name}">${heart}</button>
        </article>`;
      }).join('');
      rack.scrollTop = fromStart ? 0 : scroll;
      if (focusKey) rack.querySelector('[data-' + focusKey + '="' + focus.dataset[focusKey] + '"]')?.focus({preventScroll:true});
    }
    el.addEventListener('click', e => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const {tab: next, fav: id, wear, lock: slot} = btn.dataset;
      if (next || btn === fav) {
        favoritesOnly = next ? false : !favoritesOnly;
        if (next) tab = next;
        display(store.get(),true);
      } else if (id) store.dispatch('fav',id);
      else if (wear) store.dispatch('wear',wear);
      else if (slot) {
        store.dispatch('lock',slot);
        WD.notify(store.get().locked.includes(slot) ? '已锁定，搭三套时会保留这件' : '已解锁');
      }
    });
    store.subscribe(display);
    display();
  };
})();
