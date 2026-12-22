import './styles/main.css'
import { Audio } from './engine/audio'
import { Assets } from './engine/assets'
import { GameLoop } from './engine/loop'
import { Renderer, suggestQuality } from './engine/renderer'
import { ProgressStore } from './education/progress'
import { LearningScene } from './game/learning'
import { LearningUi } from './ui/learningUi'

async function boot(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#game')
  const mount = document.querySelector<HTMLElement>('#ui')
  if (!canvas || !mount) throw new Error('عنصرهای اصلی بازی پیدا نشدند.')

  document.documentElement.lang = 'fa'
  document.documentElement.dir = 'rtl'
  const progress = new ProgressStore()
  const audio = new Audio()
  const renderer = new Renderer(canvas, suggestQuality())
  const assets = new Assets()
  const scene = new LearningScene(renderer, assets)
  const ui = new LearningUi(mount, scene, progress, audio)
  const loop = new GameLoop({
    step: dt => { scene.step(dt); ui.step(dt) },
    render: () => scene.render(),
  })
  loop.start()

  // The educational UI and procedural scene are immediately playable; GLB companions load
  // without blocking first paint and retain their emoji fallback if a model cannot be fetched.
  void scene.loadCompanions(undefined, label => console.warn(`بارگذاری همراه ${label} انجام نشد؛ از تصویر جایگزین استفاده می‌شود.`))

  if (import.meta.env.DEV) {
    void Promise.all([import('../scripts/manus-tuning/adapter.js'), import('./game/tuning')])
      .then(([{ registerGameTuning }, { tuning }]) => registerGameTuning(tuning))
      .catch(error => console.warn('ثبت تنظیمات توسعه انجام نشد:', error))
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) progress.flushTime()
  })
  window.addEventListener('beforeunload', () => progress.flushTime())
  ;(window as unknown as { __game: unknown }).__game = { scene, ui, progress, renderer, assets }
}

boot().catch(error => {
  console.error(error)
  const mount = document.getElementById('ui')
  if (mount) {
    const message = document.createElement('div')
    message.className = 'fatal'
    message.dir = 'rtl'
    message.textContent = `اجرای بازی آغاز نشد: ${String((error as Error)?.message ?? error)}`
    mount.replaceChildren(message)
  }
})
