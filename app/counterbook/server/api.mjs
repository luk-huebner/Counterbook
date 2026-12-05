// The few things the browser cannot do itself: reading a photo on this machine and finding the sample booklets.
// Photos stay in memory: they go from the request straight into the reader and are gone afterwards.
import { spawn } from 'node:child_process'
import { existsSync, readdirSync, createReadStream } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { buildReader } from './build-reader.mjs'

const here = p => fileURLToPath(new URL(p, import.meta.url))
const READER = here('./reader/bin/reader')
// the organisers' booklets stay in the team's private repository next door; our own invented ones are part of the app
const SAMPLES = process.env.SAMPLES_DIR ? [process.env.SAMPLES_DIR] : [here('../../start-hack-zurich-2026-team-knowledge/data/GSK_Data_Pack/03_Vaccination_booklets/'), here('../../../data/GSK_Data_Pack/03_Vaccination_booklets/'), here('../samples/')] // next to the team repository, or inside it in app/counterbook
const MAX = 30 * 1024 * 1024, PATIENCE = 45_000

/** Phones need this key (it is in the QR code); the Mac itself does not. */
export const KEY = process.env.APP_KEY || randomBytes(4).toString('hex')

export function prepare() {
  if (!existsSync(READER)) try { buildReader() } catch (e) { console.error('The booklet reader could not be compiled:', e.message) }
  if (!existsSync(READER)) return false
  reader()
  return true
}

// One reader stays in memory, so that the recogniser is loaded only once. Photos go through it one after the other.
let child, waiting = [] // each: { image, ok, fail, timer, tries }
function reader() {
  if (child) return child
  globalThis.bookletReader?.kill() // left over when the development server reloads this file
  const p = (globalThis.bookletReader = spawn(READER, ['--serve'], { stdio: ['pipe', 'pipe', 'ignore'] }))
  let got = Buffer.alloc(0)
  p.stdout.on('data', d => {
    got = Buffer.concat([got, d])
    while (got.length >= 4 && got.length >= 4 + got.readUInt32BE(0)) {
      const n = got.readUInt32BE(0), text = got.toString('utf8', 4, 4 + n)
      got = got.subarray(4 + n)
      const job = waiting.shift()
      if (job) { clearTimeout(job.timer); job.ok(text) }
      feed()
    }
  })
  const gone = () => { if (child !== p) return; child = undefined; const job = waiting[0]; if (job) { clearTimeout(job.timer); job.sent = false; if (++job.tries > 1) { waiting.shift(); job.fail(new Error('reader stopped')) } feed() } }
  p.on('error', gone); p.on('close', gone); p.stdin.on('error', () => {})
  return (child = p)
}
function feed() {
  const job = waiting[0]
  if (!job || job.sent) return
  const p = reader(), head = Buffer.alloc(4)
  job.sent = true
  head.writeUInt32BE(job.image.length)
  job.timer = setTimeout(() => { job.tries = 9; p.kill('SIGKILL') }, PATIENCE)
  p.stdin.write(head); p.stdin.write(job.image)
}
const read = image => new Promise((ok, fail) => { waiting.push({ image, ok, fail, tries: 0 }); feed() })
process.on('exit', () => child?.kill())

/** File name → full path. */
const samples = () => new Map(SAMPLES.filter(d => existsSync(d)).flatMap(d => readdirSync(d).filter(f => /^[\w-]+\.jpe?g$/i.test(f)).sort().map(f => [f, join(d, f)])))
export function lanAddresses() {
  return Object.values(networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal).map(a => a.address)
}

const json = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(typeof body === 'string' ? body : JSON.stringify(body)) }
/** Requests through a tunnel also arrive from this machine; their forwarding headers give them away. */
export const forwarded = req => !!(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.headers['forwarded'])
const isLocal = req => !forwarded(req) && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
/** The key from the link, or the cookie the link left behind. */
export const hasKey = req => { const u = new URL(req.url, 'http://x'); return u.searchParams.get('k') === KEY || req.headers['x-key'] === KEY || (req.headers.cookie ?? '').split(/;\s*/).includes(`k=${KEY}`) }

/** Connect-style middleware, used by `npm run dev` and `npm start`. */
export async function api(req, res, next) {
  const url = new URL(req.url, 'http://x')
  if (!url.pathname.startsWith('/api/')) return next()
  if (!isLocal(req) && !hasKey(req)) return json(res, 403, { error: 'key' })
  try {
    if (url.pathname === '/api/status') return json(res, 200, { reader: existsSync(READER), samples: [...samples().keys()], lan: isLocal(req) ? lanAddresses() : [], key: KEY })
    if (url.pathname === '/api/read' && req.method === 'POST') {
      if (!existsSync(READER)) return json(res, 501, { error: 'no-reader' })
      const parts = []
      let size = 0
      for await (const d of req) { size += d.length; if (size > MAX) return json(res, 413, { error: 'too-big' }); parts.push(d) }
      if (!size) return json(res, 400, { error: 'empty' })
      return json(res, 200, await read(Buffer.concat(parts)))
    }
    const name = url.pathname.match(/^\/api\/samples\/([\w-]+\.jpe?g)$/i)?.[1]
    const file = name && samples().get(name)
    if (file) { res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'no-store' }); return createReadStream(file).pipe(res) }
    return json(res, 404, { error: 'not-found' })
  } catch (e) {
    console.error('api', e.message)
    if (!res.headersSent) json(res, 500, { error: 'failed' })
  }
}
