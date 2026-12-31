(() => {
  'use strict';
  const WD = window.WD ||= {};
  const key = 'thinkbeyond.wardrobe.v1';
  const slots = ['hair', 'top', 'bottom', 'outer', 'dress', 'shoes', 'bag', 'ornament'];
  const removable = ['outer', 'bag', 'ornament'];
  WD.init = (items, initialOutfit) => {
    const catalog = new Map(items.map(item => [item.id, item]));
    const match = (id, slot) => catalog.get(id)?.slot === slot;
    const defaults = Object.fromEntries(slots.map(slot => [slot,
      match(initialOutfit[slot], slot) ? initialOutfit[slot] :
        (removable.includes(slot) || slot === 'dress') ? null :
          items.find(it => it.slot === slot)?.id ?? null]));
    const listeners = new Set();
    const history = [];
    const split = o => ({ top: o.top, bottom: o.bottom });
    const list = value => Array.isArray(value) ? [...new Set(value)] : [];
    let outfit = {...defaults}, last = split(defaults), locked = [], favorites = [];
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (saved?.outfit) {
        for (const slot of slots) {
          const id = saved.outfit[slot];
          if (match(id, slot) || (id === null && removable.includes(slot))) outfit[slot] = id;
        }
        if (outfit.dress) {
          for (const slot of ['top','bottom']) {
            if (match(saved.last?.[slot], slot)) last[slot] = saved.last[slot];
            outfit[slot] = null;
          }
        } else last = split(outfit);
        locked = list(saved.locked).filter(s => slots.includes(s) && outfit[s]);
        favorites = list(saved.favorites).filter(id => catalog.has(id));
      }
    } catch { /* Storage can be unavailable in a private or local file context. */ }

    const get = () => ({outfit: {...outfit}, locked: [...locked], favorites: [...favorites]});
    const toggle = (array, value) => array.includes(value) ?
      array.filter(v => v !== value) : [...array, value];
    const snapshot = () => ({outfit: {...outfit}, last: {...last}, locked: [...locked]});
    function publish() {
      try { localStorage.setItem(key, JSON.stringify({...get(), last})); } catch { /* Memory mode. */ }
      for (const listener of listeners) listener(get());
      return true;
    }
    function dispatch(type, value) {
      if (type === 'fav') {
        if (!catalog.has(value)) return false;
        favorites = toggle(favorites, value);
        return publish();
      }
      if (type === 'undo') {
        if (!history.length) return false;
        ({outfit, last, locked} = history.pop());
        return publish();
      }
      const before = snapshot();
      if (type === 'lock') {
        if (!slots.includes(value) || !outfit[value]) return false;
        locked = toggle(locked, value);
      } else {
        let patch;
        if (type === 'reset') patch = defaults;
        else if (type === 'apply' && value && typeof value === 'object') patch = value;
        else if (type === 'wear' && catalog.has(value)) {
          const {slot} = catalog.get(value);
          const worn = outfit[slot] === value;
          if (worn && slot === 'dress') patch = {...last, dress: null};
          else patch = {[slot]: worn && removable.includes(slot) ? null : value};
        } else return false;
        const next = {...outfit};
        for (const slot of slots) {
          if (!Object.hasOwn(patch, slot)) continue;
          if (patch[slot] !== null && !match(patch[slot], slot)) return false;
          next[slot] = patch[slot];
        }
        if (patch.dress) next.top = next.bottom = null;
        else if (patch.top || patch.bottom || patch.dress === null) {
          next.dress = null;
          next.top ||= last.top;
          next.bottom ||= last.bottom;
        }
        if ((!next.dress && (!next.top || !next.bottom)) ||
          (defaults.shoes && !next.shoes) || (defaults.hair && !next.hair)) return false;
        const conflict = locked.find(s => next[s] !== outfit[s]);
        if (conflict && type !== 'reset') {
          WD.notify?.('请先解锁「' + catalog.get(outfit[conflict]).name + '」');
          return false;
        }
        if (slots.every(s => next[s] === outfit[s]) && !(type === 'reset' && locked.length)) return false;
        if (type === 'reset') locked = [];
        outfit = next;
        if (!outfit.dress) last = split(outfit);
      }
      history.push(before);
      if (history.length > 80) history.shift();
      return publish();
    }
    return {get, dispatch, canUndo: () => history.length > 0,
      subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }};
  };
})();
