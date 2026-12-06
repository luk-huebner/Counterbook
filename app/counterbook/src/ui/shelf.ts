/**
 * The photos of the customer's profile: booklet pages (ids from 1 up) and confirmations of a vaccination (ids below 0). Kept in this browser only (IndexedDB), and only after the person
 * said yes to keeping the profile on the phone; deleted with the profile. Nothing here leaves the phone.
 */
const DB = 'counterbook', STORE = 'pages'

const open = () => new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open(DB, 1)
  r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE) }
  r.onsuccess = () => ok(r.result)
  r.onerror = () => no(r.error)
})
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  return new Promise<T>((ok, no) => {
    const tx = db.transaction(STORE, mode), q = f(tx.objectStore(STORE))
    tx.oncomplete = () => { ok(q.result); db.close() }
    tx.onerror = tx.onabort = () => { no(tx.error); db.close() }
  })
}

/** False when the browser keeps nothing (private mode); the photos then stay until the tab is closed. */
export async function keepPage(id: number, photo: Blob): Promise<boolean> {
  try { await run('readwrite', s => s.put(photo, id)); return true } catch { return false }
}
export async function loadPages(ids: number[]): Promise<Map<number, Blob>> {
  const out = new Map<number, Blob>()
  for (const id of ids) try { const b = await run<Blob | undefined>('readonly', s => s.get(id)); if (b) out.set(id, b) } catch { /* not kept */ }
  return out
}
export async function dropPage(id: number) { try { await run('readwrite', s => s.delete(id)) } catch { /* not kept */ } }
export async function dropPages() { try { await run('readwrite', s => s.clear()) } catch { /* not kept */ } }

/**
 * The photos of this tab, upright. They stay while the person moves between the pages of the app; on the phone itself
 * only once the profile is kept there (keepHeld).
 */
const held = new Map<number, { url: string; blob: Blob }>(), written = new Set<number>()
export const heldPhoto = (id: number) => held.get(id)
export const heldIds = () => [...held.keys()]
export function hold(id: number, blob: Blob, url = URL.createObjectURL(blob)) { held.set(id, { url, blob }) }
/** The profile is kept on the phone: so are its photos. */
export function keepHeld() { for (const [id, x] of held) if (!written.has(id)) { written.add(id); void keepPage(id, x.blob) } }
/** One photo gone, here and on the phone. */
export function letGo(id: number) { const x = held.get(id); if (x) URL.revokeObjectURL(x.url); held.delete(id); written.delete(id); void dropPage(id) }
/** With the profile, the photos go too. */
export function forgetPhotos() { for (const x of held.values()) URL.revokeObjectURL(x.url); held.clear(); written.clear() }
/** The kept photos not yet in this tab, from the phone; returns the ids found. */
export async function loadHeld(ids: number[]): Promise<number[]> {
  const missing = ids.filter(id => !held.has(id))
  if (!missing.length) return []
  const found = await loadPages(missing)
  for (const [id, blob] of found) if (!held.has(id)) { hold(id, blob); written.add(id) }
  return [...found.keys()]
}
