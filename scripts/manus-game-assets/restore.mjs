import { copyFile, mkdir, readFile, stat } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const companions = ['monkey', 'rabbit', 'bear', 'owl']

async function exists(path) {
  try {
    return (await stat(path)).isFile()
  } catch {
    return false
  }
}

for (const name of companions) {
  const filename = `${name}-idle.glb`
  const source = resolve(projectRoot, 'public/assets/models', filename)
  const runtime = resolve(projectRoot, 'public/companions', filename)

  if (!(await exists(source))) {
    if (await exists(runtime)) {
      console.warn(`Using existing runtime companion asset (source model unavailable): ${filename}`)
      continue
    }
    throw new Error(`Required companion asset is missing from both public/assets/models and public/companions: ${filename}`)
  }

  await mkdir(dirname(runtime), { recursive: true })
  if (!(await exists(runtime))) {
    await copyFile(source, runtime)
    console.log(`Restored ${filename} from public/assets/models/`)
    continue
  }

  const [sourceBytes, runtimeBytes] = await Promise.all([readFile(source), readFile(runtime)])
  if (!sourceBytes.equals(runtimeBytes)) {
    throw new Error(`Refusing to overwrite a differing companion asset: ${filename}`)
  }
}

console.log(`Verified ${companions.length} offline companion models.`)
