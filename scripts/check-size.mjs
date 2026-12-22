import { readdir, stat } from 'node:fs/promises'
import { extname, join, relative, resolve } from 'node:path'

const dist = resolve(process.cwd(), 'dist')

async function walk(directory) {
  const files = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) files.push(...await walk(path))
    else if (entry.isFile()) files.push(path)
  }
  return files
}

let files
try {
  files = await walk(dist)
} catch (error) {
  throw new Error(`Build output not found at ${dist}; run the Vite production build first.`, { cause: error })
}

if (!files.some(path => relative(dist, path) === 'index.html')) {
  throw new Error('Build output is missing dist/index.html.')
}

const entries = await Promise.all(files.map(async path => ({ path, size: (await stat(path)).size })))
const total = entries.reduce((sum, entry) => sum + entry.size, 0)
const byExtension = new Map()
for (const entry of entries) {
  const ext = extname(entry.path).toLowerCase() || '[no extension]'
  byExtension.set(ext, (byExtension.get(ext) ?? 0) + entry.size)
}
const mib = bytes => `${(bytes / 1024 / 1024).toFixed(2)} MiB`

console.log(`Build output: ${entries.length} files, ${mib(total)} total`)
for (const [ext, size] of [...byExtension.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${ext}: ${mib(size)}`)
}
