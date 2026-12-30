'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {modes, board, dates} = require('./standings.js')
const {csv, snapshot} = require('./update.cjs')
const data = require('./eci.json')

test('all dates have five different representatives with published scores', () => {
  const cuts = dates(data.asOf)
  assert.equal(cuts.length, 9)
  assert.equal(cuts.at(-1), data.asOf)
  assert.deepEqual(cuts, [...new Set(cuts)].sort())
  const seen = new Set()
  for (const date of cuts) for (const mode of Object.keys(modes)) {
    const top = board(data.models, mode, date)
    assert.equal(top.length, 5)
    assert.equal(new Set(top.map(m => mode === 'nations' ? m.country : m.org)).size, 5)
    for (const [i, m] of top.entries()) {
      seen.add(m.name)
      assert.ok(m.date <= date && Number.isFinite(m.score))
      if (mode === 'nations') assert.ok(!m.country.includes(','))
      if (mode === 'china') assert.equal(m.country, 'China')
      if (i) assert.ok(top[i - 1].score >= m.score)
      assert.equal(m.rank, 1 + top.filter(x => x.score > m.score).length)
    }
  }
  assert.equal(seen.size, data.models.length)
})

test('a stronger new model replaces its predecessor, ties share rank and votes never count', () => {
  const models = ['A', 'B', 'C', 'D', 'E'].map((org, i) => ({
    org, name: org, score: 6 - i, date: '2025-01-01', country: 'China', votes: i * 30
  }))
  models.push({...models[4], name: 'new', score: 6, date: '2026-02-01'})
  const before = board(models, 'global', '2026-01-31')
  const after = board(models, 'global', '2026-02-01')
  assert.equal(before[4].name, 'E')
  assert.deepEqual(after.map(m => m.rank), [1, 1, 3, 4, 5])
  assert.equal(after[0].name, 'new')
  assert.equal(board(models, 'nations', '2026-02-01').length, 1)
})

test('CSV import handles quoting and rejects missing data, duplicate models and invalid values', () => {
  assert.deepEqual(csv('a,"b,c","d""e"\r\n"f\ng",,h\n'), [['a', 'b,c', 'd"e'], ['f\ng', '', 'h']])
  assert.throws(() => csv('a,"b'))
  assert.throws(() => snapshot('Model,eci\nx,10', data.asOf))
  const header = 'Model,Organization,Country (of organization),date,eci,Model accessibility\n'
  const rows = Array.from({length: 130}, (_, i) =>
    'M' + i + ',Org' + i + ',' + (i < 8 ? 'China' : 'Country' + i) + ',2020-01-01,' + i + ',Unknown')
  const text = header + rows.join('\n')
  assert.equal(snapshot(text, data.asOf).models.length, 10)
  assert.throws(() => snapshot(text + '\n' + rows[0], data.asOf))
  assert.throws(() => snapshot(text.replace(',129,', ',NaN,'), data.asOf))
  assert.throws(() => snapshot(text.replace('2020-01-01', '2020-02-31'), data.asOf))
  assert.throws(() => snapshot(text.replaceAll('China', 'Other'), data.asOf))
})
