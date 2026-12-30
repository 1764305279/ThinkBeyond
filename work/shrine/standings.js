'use strict'

// Shared by the offline game, the updater and the optional room server.
const standings = (() => {
  const modes = {
    global: ['全球榜', '全球每家机构各取一款最高分模型'],
    nations: ['各国榜', '按机构所在国各取一款最高分模型，跨国合作仅参与全球榜'],
    china: ['中国榜', '中国机构各取一款最高分模型']
  }
  const countries = {
    'United States of America': '美国', China: '中国', France: '法国',
    'United Kingdom': '英国', 'United Arab Emirates': '阿联酋',
    Germany: '德国', Canada: '加拿大', Japan: '日本', 'South Korea': '韩国',
    India: '印度', Switzerland: '瑞士', Singapore: '新加坡'
  }
  const country = name => name.split(',').map(c => countries[c] ?? c).join('、')

  function dates(asOf) {
    const end = new Date(asOf + 'T00:00:00Z')
    const quarter = Math.floor(end.getUTCMonth() / 3) * 3
    const past = Array.from({length: 8}, (_, index) =>
      new Date(Date.UTC(end.getUTCFullYear(), quarter - (7 - index) * 3, 0))
        .toISOString().slice(0, 10))
    return [...past, asOf]
  }

  function board(models, mode, date) {
    const eligible = models.filter(m => m.date <= date &&
      (mode !== 'nations' || !m.country.includes(',')) &&
      (mode !== 'china' || m.country === 'China'))
    eligible.sort((a, b) => b.score - a.score || b.date.localeCompare(a.date) ||
      a.name.localeCompare(b.name, 'en'))
    const used = new Set()
    const top = []
    for (const m of eligible) {
      const group = mode === 'nations' ? m.country : m.org
      if (used.has(group)) continue
      used.add(group)
      const last = top.at(-1)
      top.push({...m, rank: last?.score === m.score ? last.rank : top.length + 1})
      if (top.length === 5) break
    }
    return top
  }

  return {modes, dates, board, country}
})()

if (typeof module !== 'undefined') module.exports = standings
