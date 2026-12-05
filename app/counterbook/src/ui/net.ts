/** Talks to the small server on this machine. Nothing goes anywhere else. */
import type { RawPage } from '../reader/parse.ts'

export interface Status { reader: boolean; samples: string[]; lan: string[]; key: string }

const url = new URL(location.href)
if (url.searchParams.has('k')) {
  try { sessionStorage.setItem('k', url.searchParams.get('k')!) } catch { /* private mode */ }
  url.searchParams.delete('k')
  history.replaceState(null, '', url)
}
let key = ''
try { key = sessionStorage.getItem('k') ?? '' } catch { /* private mode */ }
const headers = (): Record<string, string> => (key ? { 'x-key': key } : {})
/** The key this page was opened with; a phone outside this machine needs it to open the patient page through a tunnel. */
export const accessKey = () => key

export async function status(): Promise<Status | 'key' | 'offline'> {
  try {
    const r = await fetch('/api/status', { headers: headers() })
    if (r.status === 403) return 'key'
    if (!r.ok || !r.headers.get('content-type')?.includes('json')) return 'offline'
    return (await r.json()) as Status
  } catch { return 'offline' }
}
export async function readPhoto(image: Blob): Promise<RawPage> {
  const r = await fetch('/api/read', { method: 'POST', body: image, headers: headers() })
  if (!r.ok) throw new Error(String(r.status))
  const page = (await r.json()) as RawPage
  if (page.error) throw new Error(page.error)
  return page
}
export async function samplePhoto(name: string): Promise<Blob> {
  const r = await fetch(`/api/samples/${name}`, { headers: headers() })
  if (!r.ok) throw new Error(String(r.status))
  return r.blob()
}

/** A link another phone can open: from this Mac the address in the local network, through the private internet link with its key. */
export function shareLink(hash: string, lan: string[], access: string): string {
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname), base = local && lan[0] ? `http://${lan[0]}:${location.port}` : location.origin
  const k = access || key, q = !local && k ? `?k=${encodeURIComponent(k)}` : ''
  return `${base}${location.pathname}${q}${hash}`
}
