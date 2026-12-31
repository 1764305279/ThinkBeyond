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
    {name: '可可学院', outfit: {
      hair:'hair-pony', top:'top-shirt', bottom:'bottom-plaid', outer:'outer-camel',
      dress:null, shoes:'shoes-red', bag:'bag-red', ornament:'ornament-bow',
    }},
    {name: '星月晚宴', outfit: {
      hair:'hair-bun', top:null, bottom:null, outer:null,
      dress:'dress-night', shoes:'shoes-jade', bag:'bag-pearl', ornament:'ornament-jade',
    }},
    {name: '初夏花园', outfit: {
      hair:'hair-wave', top:null, bottom:null, outer:null,
      dress:'dress-yellow', shoes:'shoes-jade', bag:'bag-pearl', ornament:null,
    }},
  ];
  const same = (a, b) => Object.keys(a).every(k => a[k] === b[k]);

  // Apply locks to the whole silhouette before trying accessories. The store
  // is only changed once, when the selected preview is confirmed.
  function compose({outfit, locked}, catalog) {
    const looks = [];
    for (const style of styles) {
      if (style.outfit.dress && (locked.includes('top') || locked.includes('bottom'))) continue;
      const next = {...outfit};
      for (const [slot, id] of Object.entries(style.outfit)) {
        if (!locked.includes(slot) && (id === null || catalog.get(id)?.slot === slot)) next[slot] = id;
      }
      if (next.dress) next.top = next.bottom = null;
      if (!next.dress && (!next.top || !next.bottom)) continue;
      if (!looks.some(look => same(look.outfit, next))) looks.push({...style, outfit: next});
    }
    return looks;
  }

  const papers = {
    rose: {name:'樱桃', ink:'#98283b', edge:'#f5ded0', petal:'#facbc1', leaf:'#899268'},
    blue: {name:'海盐', ink:'#315580', edge:'#cfdfed', petal:'#c6daef', leaf:'#65909b'},
    jade: {name:'青瓷', ink:'#315c54', edge:'#d9e6d6', petal:'#e6e9cc', leaf:'#608570'}
  };

  // The preview and the PNG share a single self-contained print plate.
  function printLayout(svg, number, paper) {
    const {ink, edge, petal, leaf} = papers[paper];
    const flowers = (WD.flowerSpray || '').replaceAll('#sage)', '#leaves)').replaceAll('#rose)', '#petals)');
    const layout = `<defs>
        <radialGradient id="wash" cx=".47" cy=".33" r=".8"><stop stop-color="#fffef7"/><stop offset="1" stop-color="${edge}"/></radialGradient>
        <radialGradient id="shadow"><stop stop-color="#8a5a43" stop-opacity=".28"/><stop offset="1" stop-color="#97684a" stop-opacity="0"/></radialGradient>
        <linearGradient id="leaves" x2=".86" y2=".2"><stop stop-color="${leaf}"/><stop offset=".48" stop-color="#ccc5a1"/><stop offset="1" stop-color="${leaf}"/></linearGradient>
        <linearGradient id="petals" x1=".3" y1="0" x2=".56" y2="1"><stop stop-color="#fffaf1"/><stop offset=".55" stop-color="${petal}"/><stop offset="1" stop-color="${ink}"/></linearGradient>
        <g id="sprig">${flowers}</g>
        <clipPath id="crop"><rect x="30" y="30" width="740" height="1140"/></clipPath>
      </defs>
      <rect width="800" height="1200" fill="url(#wash)"/>
      <path d="M70 1034V500A330 330 0 0 1 730 500V1034" fill="#fffdf5" opacity=".48"/>
      <g clip-path="url(#crop)" opacity=".78">
        <use href="#sprig" transform="translate(16 651) scale(.95)"/>
        <use href="#sprig" transform="translate(797 463) rotate(178) scale(.68)"/>
      </g>
      <rect x="29" y="29" width="742" height="1142" fill="none" stroke="#ab8660" stroke-width="1.5"/>
      <path d="M45 98V45H98M702 45H755V98M755 1102V1155H702M98 1155H45V1102" stroke="#b6916b" stroke-width="2" fill="none"/>
      <g text-anchor="middle" fill="${ink}" font-family="Georgia,serif">
        <text x="409" y="134" font-family="Songti SC,SimSun,serif" font-size="98" font-weight="bold" letter-spacing="18">衣橱画报</text>
        <text x="400" y="177" font-size="22" letter-spacing="8">THE WARDROBE</text>
        <path d="M72 167H212M588 167H728" stroke="#ad8664" stroke-width="1.5"/>
        <ellipse cx="400" cy="1026" rx="178" ry="22" fill="url(#shadow)"/>
        <text x="115" y="277" font-size="18" letter-spacing="4">LOOK</text>
        <text x="113" y="342" font-size="64" font-style="italic">${number}</text>
        <text transform="translate(693 574) rotate(90)" font-size="18" letter-spacing="5">PERSONAL EDITION</text>
        <text data-headline="" x="400" y="1102" font-family="Songti SC,SimSun,serif" font-weight="bold"></text>
        <text x="400" y="1147" font-size="17" letter-spacing="6">THINKBEYOND</text>
      </g>
      ${svg.replace('<svg ', '<svg x="181" y="183" width="438" height="876" ')}`;
    return WD.svg([{z:0,svg:layout}], [0,0,800,1200], '衣橱画报封面')
      .replace('<svg ', '<svg width="800" height="1200" ');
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
    let album = [], lastWorn;
    try {
      const data = JSON.parse(localStorage.getItem(albumKey));
      if (Array.isArray(data)) for (const entry of data) {
        if (typeof entry?.title !== 'string' || !entry.outfit) continue;
        const outfit = Object.fromEntries(slots.map(slot => [slot, entry.outfit[slot]]));
        const clothed = outfit.dress ? !outfit.top && !outfit.bottom : outfit.top && outfit.bottom;
        if (!clothed || !outfit.shoes || !outfit.hair ||
          !slots.every(slot => outfit[slot] === null || catalog.get(outfit[slot])?.slot === slot)) continue;
        // Earlier albums only stored a title and an outfit.
        const paper = typeof entry.paper === 'string' && Object.hasOwn(papers, entry.paper) ? entry.paper : 'rose';
        album.push({title:entry.title.slice(0,16), outfit, paper});
      }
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
        <div class="studio-options">
          <p class="studio-note" role="status"></p>
          <button id="next-looks" ${candidates.length <= 3 ? 'hidden' : ''}>换一组</button>
        </div>
        <div class="studio-looks"></div>
        <p class="studio-pieces" aria-live="polite"></p>
        <div class="studio-actions">
          <button data-close>取消</button>
          <button class="studio-primary" id="apply-look">确认试穿</button>
        </div>`);
      $('.studio-note').textContent = locked.length ? '已锁定 ' + locked.join('、') : '选择一套，确认后再换装';
      let start = 0, choice;
      const cards = $('.studio-looks');
      const flip = $('#next-looks');
      function select(index) {
        choice = candidates[start + index];
        for (const btn of cards.children) {
          btn.setAttribute('aria-pressed', Number(btn.dataset.look) === index);
        }
        $('.studio-pieces').textContent = choice ? ['top','bottom','dress','outer','shoes','bag','hair','ornament']
          .map(slot => catalog.get(choice.outfit[slot])?.name).filter(Boolean).join(' · ') : '暂无可用搭配';
        $('#apply-look').disabled = !choice;
      }
      function show() {
        cards.innerHTML = candidates.slice(start,start + 3).map(({name, outfit}, i) => `
          <button data-look="${i}">
            <span>0${start + i + 1}</span>${render(outfit)}<strong>${name}</strong>
          </button>`).join('');
        select(0);
        flip.textContent = start ? '上一组' : '换一组';
      }
      flip.onclick = () => { start = start ? 0 : 3; show(); };
      cards.onclick = e => {
        const card = e.target.closest('[data-look]');
        if (card) select(Number(card.dataset.look));
      };
      $('#apply-look').onclick = () => apply(choice.outfit);
      show();
    }

    function shoot() {
      const worn = store.get().outfit;
      const matches = entry => entry && same(entry.outfit, worn);
      const original = matches(lastWorn) ? lastWorn : album.find(matches);
      const draft = {outfit:worn, title:original?.title || '我的今日穿搭', paper:original?.paper || 'rose'};
      let current = draft;
      open('拍封面', `<div class="studio-shoot">
        <div class="studio-proof"></div>
        <div class="studio-editor">
          <div class="studio-field"><label for="cover-title">封面标题</label>
            <button id="back-to-outfit" hidden>返回当前穿搭</button>
          </div>
          <input id="cover-title" maxlength="16" autocomplete="off">
          <div class="studio-papers" role="group" aria-label="封面配色">
            ${Object.entries(papers).map(([id,p]) => `<button data-paper="${id}" style="--tone:${p.ink}">${p.name}</button>`).join('')}
          </div>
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
      const title = () => current.title.trim() || '我的今日穿搭';
      const note = $('.studio-note');
      function update() {
        const heading = $('[data-headline]');
        heading.textContent = title();
        heading.setAttribute('font-size', Math.min(54, 660 / Array.from(title()).length));
      }
      function proof() {
        for (const btn of dialog.querySelectorAll('[data-paper]')) {
          btn.setAttribute('aria-pressed', btn.dataset.paper === current.paper);
        }
        const {outfit, paper} = current;
        $('.studio-proof').innerHTML = printLayout(render(outfit), WD.lookNumber(outfit), paper);
        $('#back-to-outfit').hidden = current === draft;
        input.value = current.title;
        update();
      }
      input.oninput = () => { current.title = input.value; update(); };
      $('.studio-papers').onclick = e => {
        const paper = e.target.closest('[data-paper]')?.dataset.paper;
        if (paper) { current.paper = paper; proof(); }
      };
      $('#back-to-outfit').onclick = () => {
        current = draft;
        note.textContent = '';
        proof();
      };
      proof();

      function refresh() {
        const list = $('.studio-album');
        list.textContent = album.length ? '' : '保存后，点封面可查看原图，点「穿回」可试穿。';
        album.forEach((entry, index) => {
          const row = document.createElement('div');
          const preview = document.createElement('button');
          preview.dataset.openCover = index;
          preview.setAttribute('aria-label', '查看封面 ' + entry.title);
          preview.innerHTML = '<img alt="" loading="lazy"><strong></strong>';
          const thumb = preview.querySelector('img');
          thumb.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(render(entry.outfit));
          thumb.style.backgroundColor = papers[entry.paper].edge;
          preview.querySelector('strong').textContent = entry.title;
          preview.onclick = () => {
            current = {...entry};
            proof();
            note.textContent = '正在查看已存封面，试衣镜保持原样';
            dialog.scrollTop = 0;
            $('#back-to-outfit').focus({preventScroll:true});
          };
          const restore = document.createElement('button');
          restore.dataset.restore = index;
          restore.textContent = '穿回';
          restore.setAttribute('aria-label','穿回 ' + entry.title);
          restore.onclick = () => {
            apply(entry.outfit);
            if (!dialog.open) lastWorn = entry;
            else note.scrollIntoView({block:'nearest'});
          };
          row.append(preview,restore);
          list.append(row);
        });
        list.scrollTop = 0;
      }
      refresh();
      $('#save-look').onclick = () => {
        const entry = {...current, title:title()};
        if (matches(entry)) lastWorn = entry;
        album = [entry, ...album.filter(e => e.title !== entry.title ||
          e.paper !== entry.paper || !same(entry.outfit, e.outfit))];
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
