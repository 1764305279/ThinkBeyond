'use strict'

class Problem extends Error {
  constructor(status, message, code = 'invalid') {
    super(message)
    this.status = status
    this.code = code
  }
}

function check(ok, message = '参数无效。', status = 400, code) {
  if (!ok) throw new Problem(status, message, code)
}
function string(value, max, min = 1) {
  check(typeof value === 'string' && value.trim().length >= min && value.trim().length <= max &&
    !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value), '请检查文本长度和内容。')
  return value.trim()
}
function integer(value, min = 0, max = 1000000) {
  check(Number.isSafeInteger(value) && value >= min && value <= max, '数字超出允许范围。')
  return value
}
function flag(value) {
  check(typeof value === 'boolean')
  return Number(value)
}
function username(value) {
  const name = string(value, 24, 2)
  check(/^[\p{L}\p{N}_-]+$/u.test(name), '账号仅支持 2 至 24 个汉字、字母、数字、下划线或短横线。')
  return name
}
module.exports = {Problem, check, string, integer, flag, username}
