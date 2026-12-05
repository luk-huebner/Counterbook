// Serves the built app and the reader on this machine and to phones in the same network.
import { createServer } from 'node:http'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import QR from 'qrcode'
import { api, forwarded, hasKey, KEY, lanAddresses, prepare } from './api.mjs'

const DIST = fileURLToPath(new URL('../dist/', import.meta.url))
let port = +(process.env.PORT || 5180)
const last = process.env.PORT ? port : port + 9 // without a wish of your own, take the next free one
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.map': 'application/json' }
if (!existsSync(join(DIST, 'index.html'))) { console.error('Please run "npm run build" first.'); process.exit(1) }

const server = createServer((req, res) => api(req, res, () => {
  // Through a tunnel the whole app is private: only the link with the key opens it, and it leaves a cookie for the rest.
  if (forwarded(req) && !hasKey(req)) { res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('Private demo.') }
  if (forwarded(req) && new URL(req.url, 'http://x').searchParams.get('k') === KEY) res.setHeader('set-cookie', `k=${KEY}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=86400`)
  let path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\]|\.\.)+/, '')
  let file = join(DIST, path)
  if (!file.startsWith(DIST) || !existsSync(file) || statSync(file).isDirectory()) file = join(DIST, 'index.html')
  res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': file.includes('/assets/') ? 'max-age=31536000, immutable' : 'no-cache' })
  createReadStream(file).pipe(res)
}))
server.on('error', e => {
  if (e.code === 'EADDRINUSE' && port < last) return server.listen(++port, '0.0.0.0')
  console.error(e.code === 'EADDRINUSE' ? `Port ${port} is already in use. Try: PORT=${port + 1} npm start` : e.message)
  process.exit(1)
})
server.on('listening', async () => {
  const ready = prepare(), ips = lanAddresses()
  console.log(`\n  On this Mac:     http://localhost:${port}`)
  for (const ip of ips) console.log(`  Phone (same Wi-Fi): http://${ip}:${port}/?k=${KEY}`)
  if (!ready) console.log('\n  The booklet reader is not available here, typing in entries works.')
  if (ips[0]) console.log('\n' + await QR.toString(`http://${ips[0]}:${port}/?k=${KEY}`, { type: 'terminal', small: true }))
})
server.listen(port, '0.0.0.0')
