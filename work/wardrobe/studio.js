(() => {
  'use strict';
  const WD = window.WD ||= {};
  const albumKey = 'thinkbeyond.wardrobe.album.v1';
  const styles = [
    {name: '樱桃复古', outfit: {
      hair: 'hair-wave', top: 'top-red', bottom: 'bottom-ivory', outer: null,
      dress: null, shoes: 'shoes-red', bag: 'bag-red', ornament: 'ornament-bow',
    }},
    {name: '蓝调运动', outfit: {
      hair: 'hair-pony', top: 'top-tee', bottom: 'bottom-cargo', outer: 'outer-blue',
      dress: null, shoes: 'shoes-sport', bag: 'bag-sport', ornament: null,
    }},
    {name: '玉兰新中式', outfit: {
      hair: 'hair-bun', top: 'top-jade', bottom: 'bottom-teal', outer: null,
      dress: null, shoes: 'shoes-jade', bag: 'bag-pearl', ornament: 'ornament-jade',
    }},
  ];
  const same = (a, b) => Object.keys(a).every(k => a[k] === b[k]);

  // Work on copies. Only the confirmation button dispatches a single apply.
  function compose({outfit, locked}, catalog) {
    const looks = [];
    for (const style of styles) {
      const next = {...outfit};
      for (const [slot, id] of Object.entries(style.outfit)) {
        if (!locked.includes(slot) && (id === null || catalog.has(id))) next[slot] = id;
      }
      if (next.dress) next.top = next.bottom = null;
      if (!next.dress && (!next.top || !next.bottom)) continue;
      if (!looks.some(look => same(look.outfit, next))) looks.push({...style, outfit: next});
    }
    return looks;
  }

  // The on-screen proof and exported image use the very same SVG.
  function printLayout(svg) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1200" width="800" height="1200"
        role="img" aria-label="衣橱画报封面" font-family="Songti SC,SimSun,serif" fill="#98283b">
      <defs>
        <radialGradient id="paper-wash" cx=".47" cy=".33" r=".8"><stop stop-color="#fffef7"/><stop offset="1" stop-color="#f5ded0"/></radialGradient>
        <radialGradient id="paper-shadow"><stop stop-color="#8a5a43" stop-opacity=".28"/><stop offset="1" stop-color="#97684a" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="800" height="1200" fill="url(#paper-wash)"/>
      <path d="M70 1034V440A330 330 0 0 1 730 440V1034" fill="#fffdf5" opacity=".45"/>
      <rect x="29" y="29" width="742" height="1142" fill="none" stroke="#a16856" stroke-width="1.3"/>
      <g text-anchor="middle">
        <text x="409" y="134" font-size="98" font-weight="bold" letter-spacing="18">衣橱画报</text>
        <text x="400" y="177" font-size="22" letter-spacing="8" font-family="Georgia,serif">THE WARDROBE</text>
        <path d="M72 167H212M588 167H728" stroke="#ad7059" stroke-width="1.5"/>
        <ellipse cx="400" cy="1026" rx="178" ry="22" fill="url(#paper-shadow)"/>
        <text x="115" y="277" font-size="18" font-family="Georgia,serif" letter-spacing="4">LOOK</text>
        <text x="113" y="342" font-size="64" font-family="Georgia,serif" font-style="italic">01</text>
        <text transform="translate(693 445) rotate(90)" font-size="18" letter-spacing="5" font-family="Georgia,serif">PERSONAL EDITION</text>
        <text data-headline="" x="400" y="1102" font-weight="bold"></text>
        <text x="400" y="1147" font-size="17" letter-spacing="6" font-family="Georgia,serif">THINKBEYOND</text>
      </g>
      ${svg.replace('<svg ', '<svg x="181" y="183" width="438" height="876" ')}
    </svg>`;
  }

  async function download(svg, title) {
    const image = new Image();
    const source = new Blob([new XMLSerializer().serializeToString(svg)], {type: 'image/svg+xml'});
    const src = URL.createObjectURL(source);
    try {
      image.src = src;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 1600;
      canvas.height = 2400;
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!png) throw new Error('PNG');
      const link = document.createElement('a');
      link.download = '衣橱画报-' + title.replace(/[\\/:*?"<>|]/g, '-') + '.png';
      link.href = URL.createObjectURL(png);
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } finally {
      URL.revokeObjectURL(src);
    }
  }

  WD.mountStudio = (el, store, items, render) => {
    const catalog = new Map(items.map(item => [item.id, item]));
    const slots = Object.keys(store.get().outfit);
    const dialog = document.createElement('dialog');
    dialog.className = 'wd-studio';
    dialog.setAttribute('aria-labelledby', 'studio-name');
    el.append(dialog);
    const $ = selector => dialog.querySelector(selector);
    let album = [];
    try {
      const data = JSON.parse(localStorage.getItem(albumKey));
      if (Array.isArray(data)) album = data.filter(entry => {
        if (typeof entry?.title !== 'string' || !entry.outfit) return false;
        const o = entry.outfit;
        return (o.dress ? !o.top && !o.bottom : o.top && o.bottom) && o.shoes && o.hair &&
          slots.every(slot => o[slot] === null || catalog.get(o[slot])?.slot === slot);
      });
    } catch { /* Keep an in-memory album when file storage is disabled. */ }

    function open(title, body) {
      dialog.innerHTML = `<div class="studio-head">
        <h2 id="studio-name">${title}</h2>
        <button aria-label="关闭" data-close>
          <svg viewBox="0 0 24 24" width="21" height="21" stroke="currentColor" stroke-width="1.6"><path d="M4 4L20 20M4 20L20 4"/></svg>
        </button></div>${body}`;
      dialog.querySelectorAll('[data-close]').forEach(btn => btn.onclick = () => dialog.close());
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop = 0;
    }
    dialog.onclose = () => dialog.replaceChildren();

    function apply(outfit) {
      const now = store.get();
      if (same(now.outfit, outfit) || store.dispatch('apply', outfit)) dialog.close();
      else {
        const slot = now.locked.find(s => outfit[s] !== now.outfit[s]);
        const item = catalog.get(now.outfit[slot]);
        $('[role="status"]').textContent = item ? '请先解锁「' + item.name + '」' : '这套造型暂时无法试穿';
      }
    }

    function suggest() {
      const state = store.get();
      const candidates = compose(state, catalog);
      const locked = state.locked.map(slot => catalog.get(state.outfit[slot]).name);
      open('搭配提案', `
        <p class="studio-note" role="status"></p>
        <div class="studio-looks">${candidates.map(({name, outfit}, i) => `
          <button data-look="${i}" aria-pressed="${i === 0}">
            <span>0${i + 1}</span>${render(outfit)}<strong>${name}</strong>
          </button>`).join('')}
        </div>
        <div class="studio-actions">
          <button data-close>取消</button>
          <button class="studio-primary" id="apply-look">确认试穿</button>
        </div>`);
      $('.studio-note').textContent = locked.length ? '已锁定 ' + locked.join('、') : '选择一套，确认后再换装';
      let choice = 0;
      const cards = [...dialog.querySelectorAll('[data-look]')];
      cards.forEach((card, i) => card.onclick = () => {
        cards[choice].setAttribute('aria-pressed', 'false');
        card.setAttribute('aria-pressed', 'true');
        choice = i;
      });
      $('#apply-look').disabled = !candidates.length;
      $('#apply-look').onclick = () => apply(candidates[choice].outfit);
    }

    function shoot() {
      const {outfit} = store.get();
      open('拍封面', `<div class="studio-shoot">
        <div class="studio-proof">${printLayout(render(outfit))}</div>
        <div class="studio-editor">
          <label for="cover-title">封面标题</label>
          <input id="cover-title" maxlength="16" value="我的今日穿搭" autocomplete="off">
          <div class="studio-actions">
            <button id="save-look">保存造型</button>
            <button id="export-cover" class="studio-primary">导出 PNG</button>
          </div>
          <p class="studio-note" role="status"></p>
          <h3>我的画报</h3>
          <div class="studio-album"></div>
        </div>
      </div>`);
      const input = $('#cover-title');
      const title = () => input.value.trim() || '我的今日穿搭';
      const note = $('.studio-note');
      const update = () => {
        const heading = $('[data-headline]');
        heading.textContent = title();
        heading.setAttribute('font-size', Math.min(54, 660 / title().length));
      };
      input.oninput = update;
      update();
      const refresh = () => {
        const list = $('.studio-album');
        list.textContent = album.length ? '' : '保存后，可以在这里重新穿上。';
        album.forEach((entry, index) => {
          const restore = document.createElement('button');
          restore.dataset.restore = index;
          restore.innerHTML = render(entry.outfit) + '<strong></strong><span>穿回</span>';
          restore.querySelector('strong').textContent = entry.title;
          restore.onclick = () => apply(entry.outfit);
          list.append(restore);
        });
        list.scrollTop = 0;
      };
      refresh();
      $('#save-look').onclick = () => {
        const current = {title: title(), outfit};
        album = [current, ...album.filter(e => e.title !== current.title || !same(outfit, e.outfit))];
        try {
          localStorage.setItem(albumKey, JSON.stringify(album));
          note.textContent = '造型已保存到本机';
        } catch {
          note.textContent = '仅本次打开可用，请导出 PNG 留存';
        }
        refresh();
      };
      const button = $('#export-cover');
      button.onclick = async () => {
        button.disabled = true;
        try {
          await download($('.studio-proof > svg'), title());
          note.textContent = '已生成高清 PNG';
        } catch {
          note.textContent = '未能导出图片，请在系统浏览器重试';
        } finally {
          button.disabled = false;
        }
      };
    }

    return {suggest, shoot};
  };
})();
