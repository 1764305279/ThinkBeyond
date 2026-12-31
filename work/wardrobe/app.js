(() => {
  'use strict';
  const WD = window.WD ||= {};
  const $ = selector => document.querySelector(selector);
  const items = WD.items || [];
  const byId = new Map(items.map(it => [it.id, it]));
  let serial = 0;
  WD.svg = (layers, box, label) => {
    const prefix = 'wd' + (++serial) + '-';
    const markup = layers.slice().sort((a,b) => a.z - b.z).map(layer => layer.svg).join('')
      .replace(/(\bid=["']|url\(#|\bhref=["']#)([\w.:-]+)/g, '$1' + prefix + '$2');
    return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${box.join(' ')}" role="img" aria-label="${label}">${markup}</svg>`;
  };
  WD.render = outfit => WD.svg([
    ...(WD.figure?.(outfit) || WD.body || []),
    ...Object.values(outfit).flatMap(id => byId.get(id)?.layers || [])
  ], [0,0,600,1200], '试穿效果');
  let timer;
  WD.notify = msg => {
    clearTimeout(timer);
    $('#toast').textContent = msg;
    timer = setTimeout(() => { $('#toast').textContent = ''; }, 2200);
  };
  const store = WD.store = WD.init(items, {
    hair:'hair-wave', top:'top-red', bottom:'bottom-ivory', shoes:'shoes-red',
    bag:'bag-red', ornament:'ornament-bow', outer:null, dress:null
  });
  const looks = items.filter(i => i.slot === 'top' || i.slot === 'dress');
  WD.lookNumber = outfit => String(1 + looks.findIndex(i => i.id === (outfit.dress || outfit.top))).padStart(2,'0');
  let current;
  function draw({outfit}) {
    const key = JSON.stringify(outfit);
    if (key !== current) {
      $('#model').innerHTML = WD.render(outfit);
      current = key;
      $('#look').textContent = WD.lookNumber(outfit);
    }
    $('#undo').disabled = !store.canUndo();
  }
  store.subscribe(draw);
  draw(store.get());
  $('#undo').onclick = () => store.dispatch('undo');
  $('#reset').onclick = () => store.dispatch('reset');
  $('#zoom').onclick = () => {
    const zoom = $('#scene').classList.toggle('closeup');
    const model = $('#model');
    model.scrollTop = 0;
    model.tabIndex = zoom ? 0 : -1;
    $('#zoom').setAttribute('aria-pressed', zoom);
    $('#zoom').setAttribute('aria-label', zoom ? '查看全身' : '放大查看');
    if (zoom) {
      model.focus({preventScroll:true});
      WD.notify('上下滚动可查看裙摆和鞋子');
    }
  };
  // Layered botanical plate. Its negative space keeps the silhouette readable.
  const leaf = (x,y,a,s) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})">
    <path d="M0 0Q-24-24 4-66Q21-34 0 0" fill="url(#sage)" stroke="#93905e" stroke-width=".6"/>
    <path d="M0 2Q-5-22 4-65M-1-13L-8-30M-1-25L9-39M1-40L-3-52" fill="none" stroke="#fffaeb" stroke-width="1.2"/></g>`;
  const bloom = (x,y,scale,rotation) => `<g transform="translate(${x} ${y}) rotate(${rotation}) scale(${scale})">
    ${Array.from({length:5},(_,i)=>`<g transform="rotate(${72*i}) scale(${i%2?.96:1.06})">
    <path d="M0 1C-14-6-28-21-22-34Q-21-42-8-46L-3-40Q6-52 17-40C30-26 11-6 0 1Z" fill="url(#rose)" stroke="#d8938a" stroke-width=".7"/>
    <path d="M0-2Q8-14 14-30M-1-2L-12-25M0-2L-1-32" stroke="#c67473" fill="none" stroke-width=".6" opacity=".5"/></g>`).join('')}
    ${Array.from({length:16},(_,i)=>`<g transform="rotate(${22.5*i}) scale(${.8+.22*Math.sin(i*15)})"><path d="M0 2Q-1-14 6-19" fill="none" stroke="#b25548"/><ellipse cx="6" cy="-19" rx="1.3" ry="2.3" fill="#b79148"/></g>`).join('')}
    <circle r="5" fill="#e6b46e"/></g>`;
  const spray = `<g><path d="M-20 383Q116 332 107 210C97 120 179 157 197 39M50 352Q0 316 12 247M105 269Q134 225 208 208Q238 206 258 170M108 201Q95 130 54 131M144 123Q136 63 113 55" stroke="#916b53" fill="none" stroke-width="3"/>
    ${leaf(75,320,42,1.44)}${leaf(86,300,-65,1.1)}${leaf(114,252,8,.85)}
    ${leaf(144,230,93,1.1)}${leaf(166,215,16,.74)}${leaf(119,156,-47,.8)}
    ${leaf(164,106,61,.89)}${leaf(32,330,-59,.92)}${leaf(115,165,-17,.7)}
    ${bloom(89,282,1.1,30)}${bloom(37,285,.74,0)}${bloom(19,211,1.28,7)}
    ${bloom(183,210,.66,20)}${bloom(215,206,.42,0)}${bloom(76,142,.63,18)}
    ${bloom(132,117,.77,40)}${bloom(109,69,.46,19)}${bloom(190,61,.44,6)}
    <path d="M193 53Q177 16 208 13Q223 38 193 53M246 189Q241 153 271 152Q278 174 246 189" fill="url(#rose)" stroke="#c97768"/></g>`;
  WD.flowerSpray = spray;
  $('#garden').innerHTML = `<svg aria-hidden="true" viewBox="0 0 800 900" preserveAspectRatio="none" width="100%" height="100%">
    <defs>
    <linearGradient id="sage" x2=".86" y2=".2"><stop stop-color="#797e53"/><stop offset=".48" stop-color="#b9b68c"/><stop offset="1" stop-color="#7d8b68"/></linearGradient>
    <linearGradient id="rose" x1=".3" y1="0" x2=".56" y2="1"><stop stop-color="#fffaf1"/><stop offset=".52" stop-color="#facbc1"/><stop offset=".89" stop-color="#c55d62"/><stop offset="1" stop-color="#ad3d4d"/></linearGradient>
    <pattern id="flecks" width="85" height="119" patternUnits="userSpaceOnUse">${Array.from({length:90},(_,i)=>`<circle cx="${i*17.85%85}" cy="${(i*47.48 + i*i*4.3)%119}" r="${.2+(i%3)/5}" fill="#67402c" opacity=".14"/>`).join('')}</pattern>
    </defs>
    <path fill="#fffdf6" opacity=".42" d="M102 836V404A298 298 0 0 1 698 404V836Z"/>
    <path fill="none" stroke="#cba375" opacity=".53" stroke-width=".9" d="M88 822V400A312 312 0 0 1 712 400V822M95 821V401A305 305 0 0 1 705 401V822"/>
    <rect width="800" height="900" fill="url(#flecks)"/>
    <g transform="translate(-30 510) rotate(8)" opacity=".76">${spray}</g>
    <g transform="translate(850 275) rotate(174) scale(.85)" opacity=".62">${spray}</g>
    <g fill="url(#rose)" opacity=".78">
    <path d="M567 153q30-34 38-20q-1 22-38 20M123 457q28 17 19 35q-19-4-19-35M686 601q12-38 29-35q7 24-29 35M723 657q17-8 25 0q-4 13-25 0M192 821q29-17 38-2q-14 14-38 2M557 854q28-23 44-9q-13 20-44 9M621 793q20-16 31-6q-14 15-31 6M167 352q17-25 36-22q-8 22-36 22"/>
    </g></svg>`;
  const locks = $('#locks');
  const trigger = $('#lock-menu');
  function pins({outfit,locked}) {
    trigger.querySelector('span').textContent = locked.length ? '已锁 ' + locked.length : '锁定';
    trigger.classList.toggle('active',!!locked.length);
    locks.innerHTML = '<div>锁定穿搭</div>' + Object.entries(outfit).filter(([,id])=>id)
      .map(([slot,id])=>`<button data-pin="${slot}" aria-pressed="${locked.includes(slot)}"><i style="background:${byId.get(id).color}"></i>${byId.get(id).name}<b>${locked.includes(slot)?'解锁':'锁定'}</b></button>`).join('');
  }
  trigger.onclick = () => {
    locks.hidden = !locks.hidden;
    trigger.setAttribute('aria-expanded',!locks.hidden);
  };
  locks.onclick = e => {
    const btn = e.target.closest('[data-pin]');
    if (!btn) return;
    store.dispatch('lock',btn.dataset.pin);
    locks.querySelector('[data-pin="'+btn.dataset.pin+'"]')?.focus({preventScroll:true});
  };
  document.addEventListener('click', e => {
    if (!locks.hidden && !e.target.closest('#locks,#lock-menu,[data-pin]')) trigger.click();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !locks.hidden) { trigger.click(); trigger.focus(); }
    else if (e.key === 'Escape' && $('#scene').classList.contains('closeup') && !document.querySelector('dialog[open]')) {
      $('#zoom').click();
      $('#zoom').focus();
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !document.querySelector('dialog[open]') && !e.target.matches('input,textarea')) {
      e.preventDefault();
      store.dispatch('undo');
    }
  });
  store.subscribe(pins);
  pins(store.get());
  WD.mountCloset($('#closet'), store, items);
  if (WD.mountStudio) {
    const studio = WD.mountStudio($('#studio'), store, items, WD.render);
    $('footer').hidden = false;
    $('#suggest').onclick = studio.suggest;
    $('#shoot').onclick = studio.shoot;
  }
})();
