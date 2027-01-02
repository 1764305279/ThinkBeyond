// JCS for the v1 subset (strict UTF-8, safe integers, normalized strings).
export function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']'
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(key =>
      canonical(key) + ':' + canonical(value[key])).join(',') + '}'
  }
  if (typeof value === 'number') check(Number.isSafeInteger(value), 'INVALID_NUMBER')
  if (typeof value === 'string') check(value.normalize() === value && value.isWellFormed(), 'INVALID_TEXT')
  return JSON.stringify(value)
}

export function check(ok, code) {
  if (!ok) throw Object.assign(new Error(code), { code })
}

export const features = ['rules.v1', 'field2d.v1', 'draw2d.v1', 'input.pointer.v1']
export const profile = { channel: 'web', api: '1.0.0', abi: 1, features }

export function compatible(requires, client) {
  // Both the preview API and its sole certified engine are version 1.0.0.
  const includesV1 = range => /^>=(?:0\.\d+\.\d+|1\.0\.0) <(?:[2-9]|[1-9]\d+)\.0\.0$/.test(range)
  return client.channel === profile.channel && client.api === profile.api &&
    requires.abi === profile.abi && client.abi === requires.abi &&
    includesV1(requires.api) && includesV1(requires.engine) &&
    requires.simulation === 'fixed60.v1' && Array.isArray(client.features) &&
    requires.features.every(f => features.includes(f) && client.features.includes(f))
}

export function payload(release) {
  const { releaseId, gameId, packageVersion, manifestHash, channel, buildSetId } = release
  return { purpose: 'tb.release.v1', releaseId, gameId, packageVersion, manifestHash, channel, buildSetId }
}
