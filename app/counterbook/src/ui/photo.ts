/** Photos live in memory only: what the reader gets, and a copy that matches the coordinates it reports. */
const LONGEST = 3000

/** Draws the photo at most 3000 pixels long and turned clockwise by `angle` degrees, on a canvas of the given size (or just large enough). */
async function draw(blob: Blob, angle: number, size?: [number, number]): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' })
  const k = Math.min(1, LONGEST / Math.max(bitmap.width, bitmap.height)), w = Math.round(bitmap.width * k), h = Math.round(bitmap.height * k)
  const c = document.createElement('canvas')
  ;[c.width, c.height] = size ?? [w, h]
  const x = c.getContext('2d')!
  x.imageSmoothingQuality = 'high'
  x.translate(c.width / 2, c.height / 2); x.rotate((angle * Math.PI) / 180)
  x.drawImage(bitmap, -w / 2, -h / 2, w, h)
  bitmap.close()
  return c
}
const jpeg = (c: HTMLCanvasElement, q: number) => new Promise<Blob>((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('jpeg'))), 'image/jpeg', q))

/** Small files go to the reader as they are. Large ones are scaled down first, so that a phone does not have to send them in full. */
export async function prepare(file: Blob): Promise<Blob> {
  if (file.type === 'image/jpeg' && file.size < 2_500_000) return file
  try { return await jpeg(await draw(file, 0), 0.92) } catch { return file } // a format this browser cannot open; the reader can
}
/** A copy turned and levelled the way the reader did it, so that its boxes fit. */
export async function matching(blob: Blob, angle: number, width: number, height: number): Promise<string | undefined> {
  try { return URL.createObjectURL(await jpeg(await draw(blob, angle, [width, height]), 0.85)) } catch { return undefined }
}
