import { request } from 'node:https'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { mediaType, packages, storage, verify } from './pack.mjs'

// Local tooling only. Pin the local certificate and never follow redirects or
// let an upload address select the host or receive the publisher credential.
export function client(dir, origin) {
  const ca = readFileSync(join(dir, 'tls.pem'))
  const publisher = readFileSync(join(dir, 'publisher.key'), 'utf8')
  if (!/^https:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('LOCAL_ONLY')
  return (method, path, data, { key = randomUUID(), authorized = true, headers = {} } = {}) =>
    new Promise((resolve, reject) => {
      const url = new URL(path, origin)
      if (url.origin !== origin) return reject(new Error('ORIGIN_MISMATCH'))
      if (method === 'POST') {
        headers['Content-Type'] = 'application/json'
        if (key) headers['Idempotency-Key'] = key
        if (authorized && url.pathname.startsWith('/api/v1/games')) headers.Authorization = 'Bearer ' + publisher
        data = JSON.stringify(data)
      }
      if (method === 'PUT') headers['Content-Type'] ??= mediaType
      const req = request(url, { method, headers, ca }, res => {
        const chunks = []
        res.on('data', chunk => chunks.push(chunk))
        res.on('end', () => {
          const bytes = Buffer.concat(chunks)
          try {
            resolve({ status: res.statusCode, bytes, body: res.headers['content-type']?.startsWith('application/json') &&
              bytes.length ? JSON.parse(bytes) : null })
          } catch (error) { reject(error) }
        })
        res.on('error', reject)
      })
      req.on('error', reject)
      req.end(data)
    })
}

export async function publish(call, version) {
  if (!['1.0.0', '1.0.1'].includes(version)) throw new Error('Expected 1.0.0 or 1.0.1')
  const path = join(packages, 'a03-' + version + '.tbpkg')
  const { bytes, archiveHash, manifestHash } = verify(path)
  async function send(...args) {
    const { status, body } = await call(...args)
    if (status >= 300) throw new Error(body?.code || 'PUBLISH_FAILED')
    return body
  }
  const { gameId, projectId, revision } = await send('POST', '/api/v1/games', { title: '林间微光' })
  const base = '/api/v1/games/' + gameId
  const { uploadId, putUrl } = await send('POST', base + '/uploads', { bytes, archiveHash })
  await send('PUT', putUrl, readFileSync(path))
  return send('POST', base + '/releases', { uploadId, projectId, revision, packageVersion: version,
    manifestHash, testedHash: manifestHash })
}

if (import.meta.main) {
  const origin = 'https://127.0.0.1:8443'
  const result = await publish(client(storage, origin), process.argv[2] || '1.0.0')
  console.log(result.status, origin + '/play/' + result.releaseId)
}
