'use strict'

const {check, integer, string} = require('./common.cjs')
const {modelId,maxOutput,requestBody} = require('./providers.cjs')

// Store decimal prices as strings. One millionth of a currency unit per
// million tokens is exactly one picounit per token.
function rate(value) {
  check(typeof value === 'string' && /^\d{1,9}(?:\.\d{1,6})?$/.test(value), '单价须为非负数，最多 9 位整数、6 位小数。')
  return value
}
function micros(value) {
  const [whole, fraction = ''] = value.split('.')
  return BigInt(whole + fraction.padEnd(6,'0'))
}
function amount(pico) {
  if (pico == null) return null
  const digits = String(pico).padStart(13,'0')
  return digits.slice(0,-12) + ('.'+digits.slice(-12)).replace(/\.?0+$/,'')
}
function termsOf(b) {
  check(modelId(b.billing), '请填写合同计价模型 ID。')
  check(typeof b.currency === 'string' && /^[A-Z]{3}$/.test(b.currency), '请填写三位大写币种代码。')
  const terms = {billing:b.billing,currency:b.currency,unit:b.unit}
  if (b.unit === 'call') {
    check(['response','success'].includes(b.event), '请选择计费条件。')
    return {...terms,event:b.event,perCall:rate(b.perCall)}
  }
  check(b.unit === 'million', '请选择计价单位。')
  const optional = value => value === '' || value == null ? null : rate(value)
  const inputLimit = b.inputLimit == null || b.inputLimit === '' ? null : integer(b.inputLimit,1,9999999)
  return {...terms,inputLimit,input:rate(b.input),output:rate(b.output),read:optional(b.read),write:optional(b.write)}
}
function estimate(terms, usage, status) {
  if (!terms) return null
  if (terms.unit === 'call') {
    if (terms.event === 'response' && !usage.complete) return null
    if (terms.event === 'success' && status !== 'success') return '0'
    return String(micros(terms.perCall) * 1000000n)
  }
  const {input, output, read, write} = usage
  if (usage.invalid || input == null || output == null ||
      (terms.read != null && read == null) || (terms.write != null && write == null)) return null
  const normal = input - (read ?? 0) - (write ?? 0)
  if (normal < 0) return null
  return String(BigInt(normal)*micros(terms.input) + BigInt(output)*micros(terms.output) +
    BigInt(read ?? 0)*micros(terms.read ?? terms.input) + BigInt(write ?? 0)*micros(terms.write ?? terms.input))
}
// An input limit must be guaranteed by the supplier for the complete prompt,
// including template overhead. Byte length is an extra preflight check only.
function ceiling(terms,model,input,channel) {
  if (!terms) return null
  const unit = 10n ** BigInt(12 - new Intl.NumberFormat('en',{
    style:'currency',currency:terms.currency
  }).resolvedOptions().maximumFractionDigits)
  let total
  if (terms.unit === 'call') {
    total = micros(terms.perCall) * 1000000n
  } else {
    if (!terms.inputLimit || Buffer.byteLength(requestBody(model,input,channel)) > terms.inputLimit) return null
    const peak = [terms.input,terms.read,terms.write].filter(v=>v!=null).map(micros)
      .reduce((a,b)=>a>b?a:b)
    total = peak * BigInt(terms.inputLimit) + micros(terms.output) * BigInt(maxOutput)
  }
  return (total + unit - 1n) / unit * unit
}

function currentPrice(store, row) {
  const current = store.one(`SELECT id,terms,created FROM purchase_prices
    WHERE model=? AND channel=? AND upstream=? ORDER BY id DESC LIMIT 1`,row.id,row.channel,row.upstream)
  return current ? {...current,terms:JSON.parse(current.terms)} : null
}
function pricing(store, body, actor) {
  const row = store.model(integer(body.model,1))
  check(row && row.revision === body.revision, '模型已变更，请刷新后操作。',409)
  const old = currentPrice(store,row)
  check((old?.id ?? null) === body.previous, '采购价已变更，请刷新后操作。',409)
  const terms = termsOf(body)
  const sample = {input:4000,output:600,read:3000,write:0,complete:true}
  const quote = t => {
    if (!t) return null
    const success = estimate(t,sample,'success')
    return {currency:t.currency,success:amount(success),failed:amount(estimate(t,sample,'failed')),
      thousand:amount(BigInt(success)*1000n)}
  }
  if (!actor) return {before:quote(old?.terms),after:quote(terms)}
  const note = string(body.note,80,2)
  const id = store.run(`INSERT INTO purchase_prices(model,channel,upstream,terms,created,actor,note)
    VALUES(?,?,?,?,?,?,?)`,row.id,row.channel,row.upstream,JSON.stringify(terms),Date.now(),actor,note).lastInsertRowid
  store.audit(actor,'更新采购价',row.name+' · '+row.channel+' · '+(old?'#'+old.id:'未定价')+' → #'+id+' · '+note)
  return {id}
}

module.exports = {pricing, currentPrice, estimate, amount, ceiling}
