import { copyFile, mkdir, stat } from 'node:fs/promises'

const input = new URL('../local/private-data/', import.meta.url)
const generated = new URL('../src/data/generated/', import.meta.url)
const names = ['cantons.json', 'products.json', 'travel.json']

const available = await Promise.all(names.map(async name => {
  try {
    return (await stat(new URL(name, input))).isFile()
  } catch (error) {
    if (error.code === 'ENOENT') return false
    throw error
  }
}))
const missing = names.filter((_, index) => !available[index])
if (missing.length) {
  console.error(`Missing approved runtime data in app/counterbook/local/private-data: ${missing.join(', ')}.`)
  console.error('See the project README for private demo setup.')
  process.exitCode = 1
} else {
  await mkdir(generated, { recursive: true })
  await Promise.all(names.map(name => copyFile(new URL(name, input), new URL(name, generated))))
}
