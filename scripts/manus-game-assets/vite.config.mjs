import { defineConfig, loadEnv } from 'vite'
import { manusGameTuning } from '../manus-tuning/vite.mjs'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ['HOST', 'PORT'])
  const port = Number(env.PORT ?? 5173)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT')

  return {
    root: process.cwd(),
    base: './',
    plugins: [manusGameTuning()],
    server: {
      host: env.HOST ?? '127.0.0.1',
      port,
      strictPort: true,
      allowedHosts: ['.manuspre.computer', '.manus.computer', '.manus-asia.computer', '.manuscomputer.ai', '.manusvm.computer', 'localhost', '127.0.0.1'],
    },
    preview: { host: '127.0.0.1', port: 4173, strictPort: true },
    build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 4600, sourcemap: false },
    test: { environment: 'node', include: ['tests/**/*.test.{ts,mjs}'] },
  }
})
