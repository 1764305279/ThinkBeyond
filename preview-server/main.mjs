import { createServer } from 'node:https'
import { createHash, randomUUID } from 'node:crypto'
import { readRoute } from '../work/src/cloud-route.mjs'
import legacy from '../work/build.cjs'
import { once } from 'node:events'
import { provision, player, snapshot } from './build.mjs'
import { mediaType, storage } from './pack.mjs'
import { createStore, equal, maxArchive, requireThat } from './store.mjs'

async function receive(req, limit) {
  requireThat(!(Number(req.headers['content-length']) > limit), 413, 'BODY_LIMIT')
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    requireThat(size <= limit, 413, 'BODY_LIMIT')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

export async function serve({ dir = storage, port = 8443, playerDir = player, now = Date.now } = {}) {
  const keys = provision(dir)
  const frozen = snapshot(playerDir, keys)
  const store = createStore(dir, keys, frozen.engineHash, now)
  let local
  const server = createServer(keys.tls, async (req, res) => {
    function send(status, body, type = 'application/json', policy) {
      res.writeHead(status, { 'Content-Type': type + (type.startsWith('text/') || type === 'application/json' ? '; charset=utf-8' : ''),
        'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer', 'Cross-Origin-Resource-Policy': 'same-origin',
        'Content-Security-Policy': policy || "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'" })
      res.end(Buffer.isBuffer(body) ? body : JSON.stringify(body))
    }
    try {
      const url = new URL(req.url, origin)
      const path = url.pathname
      const mime = req.headers['content-type']?.split(';')[0]
      requireThat(req.headers.host === url.host && url.origin === origin &&
        (!req.headers.origin || req.headers.origin === origin), 403, 'ACCESS_DENIED')
      let match
      if (req.method === 'GET') {
        if ((path === '/' || path === '/cloud.html') && readRoute(url).game != null) {
          // Only the original bundled editor may handle legacy identifiers.
          if (!local) {
            legacy.ensureModels()
            const html = legacy.build(frozen.assets.get('engine.wasm'))
            const script = html.match(/<script>([\s\S]*?)<\/script>/)[1].replaceAll('\r\n', '\n')
            const digest = createHash('sha256').update(script).digest('base64')
            local = { bytes: Buffer.from(html), policy: `default-src 'none'; script-src 'sha256-${digest}' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'; frame-ancestors 'none'` }
          }
          return send(200, local.bytes, 'text/html', local.policy)
        }
        if (path === '/api/v1/catalog') return send(200, store.catalog(url.searchParams))
        if ((match = /^\/api\/v1\/releases\/(r_[\w-]+)$/.exec(path))) return send(200, store.detail(match[1]))
        if ((match = /^\/objects\/(r_[\w-]+)\/([a-f0-9]{64})$/.exec(path))) {
          const object = store.read(url, match[1], match[2])
          return send(200, object.bytes, object.type)
        }
        const name = path === '/' || /^\/play\/r_[\w-]+$/.test(path) ? 'cloud.html' : path.slice(1)
        if (frozen.assets.has(name)) {
          const type = name.endsWith('.wasm') ? 'application/wasm' : name.endsWith('.html') ?
            'text/html' : name.endsWith('.css') ? 'text/css' : 'text/javascript'
          return send(200, frozen.assets.get(name), type)
        }
      }
      if (req.method === 'PUT' && (match = /^\/uploads\/(u_[\w-]+)$/.exec(path))) {
        requireThat(mime === mediaType, 415, 'UNSUPPORTED_MEDIA')
        await store.put(url, match[1], await receive(req, maxArchive))
        return send(204)
      }
      if (req.method === 'POST' && /^\/api\/v1\/(games(\/[\w-]+\/(uploads|releases))?|releases\/r_[\w-]+\/launches)$/.test(path)) {
        const launch = path.endsWith('/launches')
        if (!launch) requireThat(equal(req.headers.authorization || '', 'Bearer ' + keys.publisher), 403, 'PUBLISHER_REQUIRED')
        requireThat(mime === 'application/json', 415, 'UNSUPPORTED_MEDIA')
        const bytes = await receive(req, 65536)
        let body
        try { body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) } catch {}
        requireThat(body && typeof body === 'object' && !Array.isArray(body), 400, 'INVALID_JSON')
        const result = await store.post(path.slice(7), req.headers['idempotency-key'], body)
        return send(launch ? 200 : path.endsWith('/releases') ? 202 : 201, result)
      }
      sendError(404, 'NOT_FOUND')
    } catch (error) {
      if (error.status) sendError(error.status, error.code, error.field)
      else if (['INVALID_TEXT', 'INVALID_NUMBER'].includes(error.code)) sendError(400, 'INVALID_JSON')
      else sendError(500, 'PREVIEW_ERROR')
    }
    function sendError(status, code, field) {
      send(status, { code, message: '预览请求失败（' + code + '）', field, retryable: status >= 500 || status === 429,
        requestId: randomUUID() })
    }
  })
  server.listen(port, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'https://127.0.0.1:' + server.address().port
  const cleanup = setInterval(store.clean, 3600000).unref()
  server.on('close', () => clearInterval(cleanup))
  return { origin, server, hash: frozen.hash, engineHash: frozen.engineHash }
}

if (import.meta.main) {
  const preview = await serve()
  console.log('ThinkBeyond', preview.origin, 'platformHash', preview.hash)
}
