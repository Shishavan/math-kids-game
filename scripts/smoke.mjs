// Educational-game smoke test; production build must exist before running.
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const port = 4300 + Math.floor(Math.random() * 500)
const url = `http://127.0.0.1:${port}/`
const out = process.env.SHOTS_DIR ?? 'shots'
mkdirSync(out, { recursive: true })
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--config', 'scripts/manus-game-assets/vite.config.mjs', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore' })
let browser
const errors = []
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
try {
  let ready = false
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(url)).ok) { ready = true; break } } catch {}
    await pause(250)
  }
  if (!ready) throw new Error('Preview server did not start')
  browser = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--enable-gpu', '--enable-unsafe-swiftshader'] }).catch(() => chromium.launch({ args: ['--ignore-gpu-blocklist', '--enable-gpu', '--enable-unsafe-swiftshader'], channel: 'chrome' }))
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  page.on('pageerror', err => errors.push(String(err)))
  page.on('response', res => { if (res.status() >= 400) errors.push(`HTTP ${res.status()} ${res.url()}`) })
  await page.goto(url)
  await page.waitForSelector('.home-screen', { timeout: 30000 })
  const root = await page.evaluate(() => ({ lang: document.documentElement.lang, dir: document.documentElement.dir, worlds: document.querySelectorAll('.world-card').length }))
  if (root.lang !== 'fa' || root.dir !== 'rtl' || root.worlds !== 5) throw new Error(`RTL/home check failed: ${JSON.stringify(root)}`)
  await page.screenshot({ path: `${out}/01-home.png` })

  await page.click('[data-world="numbers"]')
  await page.waitForSelector('.quiz-screen')
  const answer = await page.evaluate(() => window.__game.ui.question.answer)
  const wrong = await page.locator('[data-choice]').evaluateAll((nodes, correct) => nodes.find(n => Number(n.dataset.choice) !== correct)?.dataset.choice, answer)
  if (wrong == null) throw new Error('Could not find wrong-answer choice')
  await page.click(`[data-choice="${wrong}"]`)
  await page.waitForSelector('.feedback.is-gentle')
  if ((await page.locator('[data-action="retry"]').count()) !== 1) throw new Error('Wrong answer did not allow retry')
  await page.click(`[data-choice="${answer}"]`)
  await page.waitForSelector('.feedback.is-correct')
  const saved = await page.evaluate(() => ({ attempts: window.__game.progress.data.totalAttempts, correct: window.__game.progress.data.totalCorrect, raw: localStorage.getItem('adadworld.progress.v1') }))
  if (saved.attempts !== 2 || saved.correct !== 1 || !saved.raw) throw new Error(`Progress was not persisted: ${JSON.stringify(saved)}`)
  await page.screenshot({ path: `${out}/02-quiz.png` })

  await page.click('[data-action="parents"]')
  await page.waitForSelector('[data-parent-gate]')
  const gate = await page.evaluate(() => ({ question: document.querySelector('.gate-question')?.textContent, answer: window.__game.ui.gateAnswer }))
  await page.locator('[name="gate-answer"]').fill('0')
  await page.locator('[data-parent-gate] button[type="submit"]').click()
  await page.waitForSelector('.gate-error')
  if ((await page.locator('.gate-question').textContent()) !== gate.question) throw new Error('Parent-gate prompt disappeared after an incorrect attempt')
  await page.locator('[name="gate-answer"]').fill(String(gate.answer))
  await page.locator('[data-parent-gate] button[type="submit"]').click()
  await page.waitForSelector('.parents-screen')
  if ((await page.locator('.summary-card').count()) < 4) throw new Error('Parent report summary is incomplete')
  await page.screenshot({ path: `${out}/03-parents.png` })

  for (const viewport of [{ width: 390, height: 844, name: 'portrait' }, { width: 844, height: 390, name: 'landscape' }]) {
    await page.setViewportSize(viewport)
    await page.waitForTimeout(150)
    const layout = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, width: innerWidth, body: document.body.scrollWidth }))
    if (layout.scroll > layout.width + 2 || layout.body > layout.width + 2) throw new Error(`${viewport.name} horizontal overflow: ${JSON.stringify(layout)}`)
    await page.screenshot({ path: `${out}/04-${viewport.name}.png`, fullPage: true })
  }
  if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`)
  console.log(`smoke: OK — Persian RTL, 5 worlds, correct/incorrect answer, local save, parent gate/report, portrait and landscape. Screenshots: ${out}/`)
  await context.close()
  await browser.close()
  server.kill('SIGTERM')
} catch (error) {
  console.error(`smoke: FAIL — ${error?.stack ?? error}`)
  await browser?.close().catch(() => {})
  server.kill('SIGTERM')
  process.exitCode = 1
}
