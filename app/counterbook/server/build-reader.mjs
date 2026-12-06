// Compiles the on-device booklet reader. Needs a Mac with the Xcode command line tools.
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const here = p => fileURLToPath(new URL(p, import.meta.url))
export function buildReader() {
  if (process.platform !== 'darwin') return false
  mkdirSync(here('./reader/bin/'), { recursive: true })
  execFileSync('swiftc', ['-O', here('./reader/reader.swift'), '-o', here('./reader/bin/reader')], { stdio: 'inherit' })
  return true
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(buildReader() ? 'reader ready: server/reader/bin/reader' : 'The booklet reader only runs on a Mac.')
