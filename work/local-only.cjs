'use strict'

module.exports = function assertLocal(env) {
  const ci = (env.CI || '').trim().toLowerCase()
  if (env.GITHUB_ACTIONS || !['', '0', 'false', 'no', 'off'].includes(ci)) {
    throw Error('Run packaging and publishing locally, outside CI.')
  }
}
