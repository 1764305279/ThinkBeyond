'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');

const initial = {
  hair:'hair-wave', top:'top-red', bottom:'bottom-ivory', outer:null, dress:null,
  shoes:'shoes-red', bag:'bag-red', ornament:'ornament-bow'
};
function game(localStorage) {
  const context = vm.createContext({window:{}, localStorage});
  for (const file of ['store', 'model', 'tops', 'bottoms', 'extras']) {
    const filename = join(__dirname, '..', file + '.js');
    vm.runInContext(readFileSync(filename, 'utf8'), context, {filename});
  }
  const wd = context.window.WD;
  const store = wd.init(wd.items, initial);
  return {wd, ...store, read: () => structuredClone(store.get())};
}

test('catalog IDs, independent layers and thumbnail bounds', () => {
  const {wd} = game();
  const ids = new Set();
  const required = {hair:3, top:4, bottom:4, dress:2, outer:2, bag:3, shoes:3, ornament:2};
  for (const it of wd.items) {
    assert.ok(!ids.has(it.id), it.id);
    ids.add(it.id);
    assert.ok(it.slot in required && it.style && it.color && it.name, it.id);
    assert.equal(it.box.length, 4);
    assert.ok(it.box.every(Number.isFinite) && it.box[2] > 0 && it.box[3] > 0, it.id);
    assert.ok(it.layers.length);
    for (const {z, svg} of it.layers) {
      assert.ok(Number.isFinite(z) && svg.includes('<'), it.id);
      assert.doesNotMatch(svg, /<image\b|<script\b/i);
    }
  }
  for (const [slot, n] of Object.entries(required)) {
    assert.ok(wd.items.filter(it => it.slot === slot).length >= n, slot);
  }
});

test('one undo for an outfit, independent likes, guarded locks and wear history', () => {
  const {dispatch, read, subscribe, get} = game();
  const before = read();
  assert.deepEqual(before.outfit, initial);
  const current = get();
  current.outfit.top = 'wrong';
  current.favorites.push('wrong');
  assert.deepEqual(read(), before);
  let calls = 0;
  const unsubscribe = subscribe(() => calls++);
  dispatch('lock','bottom');
  dispatch('fav','top-jade');
  const pinned = read();
  dispatch('wear','dress-night');
  dispatch('apply',{...initial,bottom:'bottom-cargo'});
  dispatch('wear','missing');
  dispatch('apply',{...initial,top:'shoes-red'});
  assert.deepEqual(read(), pinned);
  assert.equal(calls, 2);
  unsubscribe();
  dispatch('apply',{...initial,top:'top-tee',outer:'outer-blue',bag:null,shoes:'shoes-sport'});
  assert.equal(read().outfit.top, 'top-tee');
  dispatch('undo');
  assert.deepEqual(read(), pinned);
  assert.equal(calls, 2);
  dispatch('lock','bottom');
  dispatch('wear','bottom-teal');
  dispatch('wear','top-jade');
  const split = read();
  dispatch('wear','dress-night');
  assert.equal(read().outfit.top, null);
  assert.equal(read().outfit.bottom, null);
  dispatch('wear','dress-night');
  assert.deepEqual(read(), split);
  for (const id of ['outer-blue','bag-red','ornament-bow']) {
    const slot = id.split('-')[0];
    if (!read().outfit[slot]) dispatch('wear',id);
    dispatch('wear',id);
    assert.equal(read().outfit[slot], null);
  }
  dispatch('reset');
  assert.deepEqual(read().outfit, initial);
  assert.deepEqual(read().favorites, ['top-jade']);
});

test('storage survives a dress, repairs invalid records, and degrades to memory', () => {
  let value = '{bad';
  const storage = {getItem: () => value, setItem: (_, next) => { value = next; }};
  assert.deepEqual(game(storage).read().outfit, initial);
  value = JSON.stringify({outfit:{top:'shoes-red',hair:null},favorites:['gone'],locked:['gone']});
  const g = game(storage);
  assert.deepEqual(g.read(), {outfit:initial, favorites:[], locked:[]});
  g.dispatch('wear','bottom-cargo');
  g.dispatch('wear','dress-yellow');
  g.dispatch('fav','top-jade');
  const restored = game(storage);
  assert.deepEqual(restored.read(), g.read());
  restored.dispatch('wear','top-shirt');
  assert.equal(restored.read().outfit.bottom,'bottom-cargo');
  const deny = () => { throw new Error('unavailable'); };
  const memory = game({getItem:deny,setItem:deny});
  memory.dispatch('wear','top-tee');
  assert.equal(memory.read().outfit.top,'top-tee');
  memory.dispatch('undo');
  assert.deepEqual(memory.read().outfit,initial);
});
