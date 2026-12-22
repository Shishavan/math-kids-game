import type { Audio } from '../engine/audio'
import type { ProgressStore, ProgressData } from '../education/progress'
import { accuracy, difficultyTier, recommendation, WORLD_IDS } from '../education/progress'
import { createQuestion, getComparisonQuestion, numberWords, persianNumber, WORLD_INFO, type Question, type WorldId } from '../education/math'
import type { LearningScene } from '../game/learning'

const formatDuration = (seconds: number) => {
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  return hours ? `${persianNumber(hours)} ساعت و ${persianNumber(minutes % 60)} دقیقه` : minutes ? `${persianNumber(minutes)} دقیقه` : `${persianNumber(seconds)} ثانیه`
}
const normalizeDigits = (value: string) => value.replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
const safeNumber = (value: string) => Number.parseInt(normalizeDigits(value), 10)

function placeValue(value: number): string {
  const n = Math.max(0, Math.min(1000, Math.floor(value)))
  const digits = [Math.floor(n / 1000), Math.floor(n / 100) % 10, Math.floor(n / 10) % 10, n % 10]
  const labels = ['هزارگان', 'صدگان', 'دهگان', 'یکان']
  const colors = ['#7c69d6', '#e77f67', '#efb94e', '#4caf7a']
  return `<div class="place-value" aria-label="نمایش ارزش مکانی ${persianNumber(n)}">${digits.map((digit, index) => `<div class="place-column" style="--bead:${colors[index]}"><b>${persianNumber(digit)}</b><span class="place-label">${labels[index]}</span><span class="bead-row">${Array.from({ length: digit }, () => '<i></i>').join('') || '<small>۰</small>'}</span></div>`).join('')}</div>`
}

function questionVisual(question: Question): string {
  if (!question.visual) return ''
  return `<div class="montessori-visual" aria-label="مهره‌های ارزش مکانی"><div class="bead-operand">${placeValue(question.visual.left)}</div><span class="visual-operation">${question.visual.operation}</span><div class="bead-operand">${placeValue(question.visual.right)}</div></div>`
}

export class LearningUi {
  screen: 'home' | 'quiz' | 'parents' | 'gate' = 'home'
  private readonly main: HTMLElement
  private activeWorld: WorldId = 'numbers'
  private question?: Question
  private answeredCurrent = false
  private feedback = ''
  private correctFeedback = false
  private dropped = new Set<number>()
  private parentAuthorized = false
  private gateAnswer = 0
  private gateQuestion = ''
  private gateError = ''
  private audioStarted = false
  private drag?: { index: number; x: number; y: number; element: HTMLElement; moved: boolean }
  private toastTimer = 0

  constructor(
    private readonly root: HTMLElement,
    private readonly scene: LearningScene,
    private readonly progress: ProgressStore,
    private readonly audio: Audio,
  ) {
    document.documentElement.lang = 'fa'
    document.documentElement.dir = 'rtl'
    document.title = 'دنیای اعداد | Number World'
    this.root.innerHTML = `<div class="app-frame"><header class="topbar"><button class="brand" data-action="home" aria-label="رفتن به خانه"><span class="brand-mark">ع</span><span>دنیای اعداد</span></button><div class="topbar-actions"><span class="wallet" aria-label="ستاره و سکه"><span>★ <b data-total-stars>۰</b></span><span>● <b data-total-coins>۰</b></span></span><button class="icon-button" data-action="sound" aria-label="تغییر صدای بازی" title="صدای بازی">♫</button><button class="parent-button" data-action="parents">پنل والدین</button></div></header><main class="screen-host" id="learning-screen" tabindex="-1"></main><div class="toast" role="status" aria-live="polite"></div><footer class="app-footer">یادگیری با بازی، قدم‌به‌قدم <span>ذخیرهٔ پیشرفت روی همین دستگاه</span></footer></div>`
    this.main = this.root.querySelector<HTMLElement>('#learning-screen')!
    this.root.addEventListener('click', event => this.onClick(event))
    this.root.addEventListener('change', event => this.onChange(event))
    this.root.addEventListener('submit', event => this.onSubmit(event))
    this.root.addEventListener('pointerdown', event => this.onPointerDown(event))
    this.root.addEventListener('pointermove', event => this.onPointerMove(event))
    this.root.addEventListener('pointerup', event => this.onPointerUp(event))
    this.root.addEventListener('pointercancel', () => this.cancelDrag())
    window.addEventListener('beforeunload', () => this.progress.flushTime())
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { this.progress.flushTime(); this.audio.stopMusic() }
      else if (this.audioStarted && !this.progress.data.muted) this.audio.startMusic()
    })
    this.render()
  }

  step(dt: number): void {
    if (this.screen === 'quiz') this.progress.addTime(dt)
  }

  private onClick(event: Event): void {
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-action], [data-world], [data-choice], [data-range], [data-difficulty]')
    if (!target) return
    if (target.hasAttribute('data-count-object')) return
    this.unlockAudio()
    const action = target.dataset.action
    if (action) {
      switch (action) {
        case 'home': this.goHome(); break
        case 'parents': this.openParents(); break
        case 'sound': this.toggleSound(); break
        case 'start-world': this.startWorld(this.activeWorld); break
        case 'next': this.nextQuestion(); break
        case 'retry': this.feedback = 'یک بار دیگر فکر کن؛ عجله‌ای نیست.'; this.render(); break
        case 'speak': this.speakCurrent(); break
        case 'practice-recommendation': this.startWorld(recommendation(this.progress.data).world); break
        case 'unlock-parents': this.screen = 'gate'; this.openGate(); break
        case 'back-to-home': this.parentAuthorized = false; this.goHome(); break
      }
      return
    }
    if (target.dataset.world) { this.startWorld(target.dataset.world as WorldId); return }
    if (target.dataset.choice !== undefined) { this.answer(safeNumber(target.dataset.choice)); return }
    if (target.dataset.range) {
      const range = safeNumber(target.dataset.range)
      if (range === 20 || range === 50 || range === 100 || range === 1000) this.progress.setPreferences({ rangeMax: range })
      this.render(); return
    }
    if (target.dataset.difficulty) {
      const difficulty = target.dataset.difficulty
      if (difficulty === 'guided' || difficulty === 'balanced' || difficulty === 'challenge') this.progress.setPreferences({ difficulty })
      this.render()
    }
  }

  private onChange(event: Event): void {
    const target = event.target as HTMLInputElement | HTMLSelectElement
    if (target.name === 'gate-answer') return
    if (target.name === 'range-max') {
      const n = safeNumber(target.value)
      if (n === 20 || n === 50 || n === 100 || n === 1000) this.progress.setPreferences({ rangeMax: n })
      this.render()
    }
  }

  private onSubmit(event: Event): void {
    const form = (event.target as HTMLElement).closest<HTMLFormElement>('[data-parent-gate]')
    if (!form) return
    event.preventDefault()
    const input = form.querySelector<HTMLInputElement>('[name="gate-answer"]')
    if (input && safeNumber(input.value) === this.gateAnswer) {
      this.parentAuthorized = true; this.screen = 'parents'; this.gateError = ''; this.render()
    } else {
      this.gateError = 'پاسخ درست نبود؛ دوباره با آرامش امتحان کنید.'; this.render()
      this.main.querySelector<HTMLInputElement>('[name="gate-answer"]')?.focus()
    }
  }

  private onPointerDown(event: PointerEvent): void {
    const object = (event.target as HTMLElement).closest<HTMLElement>('[data-count-object]')
    if (!object || this.answeredCurrent) return
    const index = safeNumber(object.dataset.countObject ?? '-1')
    if (!Number.isInteger(index) || index < 0 || !this.question?.objects?.[index]) return
    this.drag = { index, x: event.clientX, y: event.clientY, element: object, moved: false }
    object.setPointerCapture?.(event.pointerId)
  }

  private onPointerMove(event: PointerEvent): void {
    if (!this.drag) return
    const dx = event.clientX - this.drag.x, dy = event.clientY - this.drag.y
    if (Math.abs(dx) + Math.abs(dy) > 8) this.drag.moved = true
    if (this.drag.moved) {
      this.drag.element.classList.add('is-dragging')
      this.drag.element.style.transform = `translate(${dx}px, ${dy}px) scale(1.08)`
    }
  }

  private onPointerUp(event: PointerEvent): void {
    if (!this.drag) return
    const dragged = this.drag
    const dx = event.clientX - dragged.x, dy = event.clientY - dragged.y
    const didMove = dragged.moved || Math.abs(dx) + Math.abs(dy) > 8
    const underPointer = document.elementFromPoint(event.clientX, event.clientY)
    const overTray = !!underPointer?.closest('.count-tray')
    dragged.element.classList.remove('is-dragging')
    dragged.element.style.transform = ''
    if (!didMove || overTray) {
      if (this.dropped.has(dragged.index)) this.dropped.delete(dragged.index)
      else this.dropped.add(dragged.index)
      this.render()
    }
    this.drag = undefined
  }

  private cancelDrag(): void {
    if (!this.drag) return
    this.drag.element.classList.remove('is-dragging')
    this.drag.element.style.transform = ''
    this.drag = undefined
  }

  private unlockAudio(): void {
    this.audio.unlock()
    if (!this.audioStarted) {
      this.audioStarted = true
      if (!this.progress.data.muted) this.audio.startMusic()
    }
  }

  private toggleSound(): void {
    const muted = !this.progress.data.muted
    this.progress.setPreferences({ muted })
    this.audio.setVolumes(0.25, 0.42, muted)
    if (muted) this.audio.stopMusic()
    else this.audio.startMusic()
    this.render()
  }

  private startWorld(world: WorldId): void {
    this.activeWorld = world
    this.scene.setFocus(world)
    this.screen = 'quiz'
    this.feedback = ''
    this.dropped.clear()
    this.question = this.makeQuestion(world)
    this.answeredCurrent = false
    this.render()
  }

  private makeQuestion(world: WorldId): Question {
    const data = this.progress.data
    const local = data.worlds[world]
    if (world === 'wisdom' && Math.random() < 0.35) return getComparisonQuestion(local.stage, data.rangeMax)
    return createQuestion(world, local.stage, data.rangeMax, difficultyTier(local, data.difficulty))
  }

  private answer(value: number): void {
    if (!this.question || this.answeredCurrent) return
    const success = value === this.question.answer
    this.progress.answer(this.activeWorld, success)
    this.audio.play(success ? 'pickup' : 'ui')
    this.correctFeedback = success
    this.feedback = success
      ? `آفرین! ${numberWords(this.question.answer)} را پیدا کردی.`
      : `اشکالی ندارد؛ ${this.question.hint}`
    if (success) {
      this.answeredCurrent = true
      this.speak(`آفرین! ${this.question.word ?? numberWords(this.question.answer)}`)
    }
    this.render()
  }

  private nextQuestion(): void {
    if (!this.answeredCurrent) return
    this.progress.flushTime()
    this.question = this.makeQuestion(this.activeWorld)
    this.dropped.clear()
    this.answeredCurrent = false
    this.feedback = ''
    this.render()
  }

  private goHome(): void {
    this.progress.flushTime()
    this.screen = 'home'; this.question = undefined; this.parentAuthorized = false
    this.scene.setFocus('numbers')
    this.render()
  }

  private openParents(): void {
    if (this.parentAuthorized) { this.screen = 'parents'; this.render(); return }
    this.screen = 'gate'; this.openGate()
  }

  private openGate(): void {
    this.gateError = ''
    const a = 3 + Math.floor(Math.random() * 6)
    const b = 2 + Math.floor(Math.random() * 6)
    this.gateAnswer = a + b
    this.gateQuestion = `${persianNumber(a)} + ${persianNumber(b)} چند می‌شود؟`
    this.render()
  }

  private speakCurrent(): void {
    if (this.question) this.speak(`${this.question.prompt}. ${this.feedback || this.question.hint}`)
  }

  private speak(text: string): void {
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      this.toast('صدای فارسی در این مرورگر در دسترس نیست.')
      return
    }
    const voices = window.speechSynthesis.getVoices()
    const voice = voices.find(item => /^fa([-_]|$)/i.test(item.lang))
    if (!voice) {
      this.toast('برای شنیدن، صدای فارسی fa-IR باید روی دستگاه فعال باشد.')
      return
    }
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.voice = voice; utterance.lang = 'fa-IR'; utterance.rate = 0.86; utterance.pitch = 1.12
    window.speechSynthesis.speak(utterance)
  }

  private toast(message: string): void {
    const el = this.root.querySelector<HTMLElement>('.toast')!
    el.textContent = message; el.classList.add('is-visible')
    window.clearTimeout(this.toastTimer)
    this.toastTimer = window.setTimeout(() => el.classList.remove('is-visible'), 3600)
  }

  render(): void {
    const data = this.progress.data
    const totalStars = WORLD_IDS.reduce((sum, id) => sum + data.worlds[id].stars, 0)
    const totalCoins = WORLD_IDS.reduce((sum, id) => sum + data.worlds[id].coins, 0)
    this.root.querySelector('[data-total-stars]')!.textContent = persianNumber(totalStars)
    this.root.querySelector('[data-total-coins]')!.textContent = persianNumber(totalCoins)
    this.root.querySelector('[data-action="sound"]')?.setAttribute('aria-pressed', String(!data.muted))
    this.root.querySelector('.app-frame')?.classList.toggle('sound-muted', data.muted)
    if (this.screen === 'home') this.main.innerHTML = this.homeMarkup(data)
    else if (this.screen === 'quiz') this.main.innerHTML = this.quizMarkup(data)
    else if (this.screen === 'gate') this.main.innerHTML = this.gateMarkup()
    else this.main.innerHTML = this.parentsMarkup(data)
  }

  private homeMarkup(data: ProgressData): string {
    const totalDone = WORLD_IDS.reduce((sum, id) => sum + data.worlds[id].correct, 0)
    const top = recommendation(data)
    return `<section class="home-screen"><div class="welcome-panel"><div class="welcome-copy"><span class="eyebrow">یک ماجراجویی کوچک، یک کشف بزرگ</span><h1>سلام، دوست کوچولو!</h1><p>با کمک چهار دوست مهربان، عددها را کشف کن، بشمار و مسئله‌ها را حل کن.</p><div class="welcome-actions"><button class="primary-button" data-world="numbers">شروع بازی <span aria-hidden="true">←</span></button><button class="soft-button" data-action="practice-recommendation">پیشنهاد تمرین</button></div></div><div class="welcome-badges" aria-hidden="true"><span>🐒</span><span>🐇</span><span>🐻</span><span>🦉</span></div></div><div class="section-heading"><div><span class="eyebrow">پنج سرزمین یادگیری</span><h2>کدام جهان را می‌گردی؟</h2></div><p>هر جهان ۲۰ مرحله دارد؛ هر وقت خواستی می‌توانی جهان دیگری را انتخاب کنی.</p></div><section class="world-grid" aria-label="انتخاب جهان">${WORLD_IDS.map((id, index) => {
      const info = WORLD_INFO[id], p = data.worlds[id]
      return `<button class="world-card" data-world="${id}" style="--world:${info.color};--card-order:${index}" aria-label="${info.title}، مرحلهٔ ${persianNumber(p.stage)} از ۲۰"><span class="world-icon">${info.icon}</span><span class="world-copy"><b>${info.title}</b><small>${info.subtitle}</small></span><span class="world-progress"><span class="progress-rail"><i style="width:${(p.stage / 20) * 100}%"></i></span><small>مرحلهٔ ${persianNumber(p.stage)} از ۲۰</small></span><span class="world-arrow" aria-hidden="true">←</span></button>`
    }).join('')}</section><section class="home-bottom"><div class="home-stat"><span class="stat-icon">✦</span><div><b>${persianNumber(totalDone)}</b><small>تمرین درست</small></div></div><div class="home-stat"><span class="stat-icon">◷</span><div><b>${formatDuration(data.totalSeconds)}</b><small>زمان یادگیری</small></div></div><button class="recommend-card" data-action="practice-recommendation"><span>پیشنهاد همراهان</span><b>${top.text}</b><small>برای تمرین ${WORLD_INFO[top.world].title} ←</small></button></section></section>`
  }

  private quizMarkup(data: ProgressData): string {
    const question = this.question
    if (!question) return '<section class="loading-panel">آمادهٔ بازی…</section>'
    const info = WORLD_INFO[this.activeWorld]
    const stage = data.worlds[this.activeWorld].stage
    const options = question.choices.map(value => `<button class="answer-card" data-choice="${value}" ${this.answeredCurrent ? 'disabled' : ''}><span>${persianNumber(value)}</span></button>`).join('')
    const countObjects = question.objects ? `<div class="counting-area"><p>شکل‌ها را به سبد بکش یا لمس کن تا بشماری:</p><div class="object-tray">${question.objects.map((object, index) => `<button type="button" class="count-object ${this.dropped.has(index) ? 'is-counted' : ''}" data-count-object="${index}" aria-pressed="${this.dropped.has(index)}" aria-label="شکل شمارهٔ ${persianNumber(index + 1)}">${object}</button>`).join('')}</div><button type="button" class="count-tray" aria-label="سبد شمارش"><span>سبد شمارش</span><b>${persianNumber(this.dropped.size)}</b><small>از ${persianNumber(question.objects.length)}</small></button></div>` : ''
    const feedback = this.feedback ? `<div class="feedback ${this.correctFeedback ? 'is-correct' : 'is-gentle'}" role="status" aria-live="polite"><span>${this.correctFeedback ? '✦' : '♡'}</span><p>${this.feedback}</p>${this.correctFeedback ? `<div class="answer-reveal"><b>${persianNumber(question.answer)} · ${question.word ?? numberWords(question.answer)}</b>${placeValue(question.answer)}</div><button class="primary-button next-button" data-action="next">${stage >= 20 ? 'یک تمرین دیگر' : 'مرحلهٔ بعد'} <span>←</span></button>` : `<button class="soft-button retry-button" data-action="retry">دوباره تلاش می‌کنم</button>`}</div>` : ''
    return `<section class="quiz-screen"><div class="quiz-toolbar"><button class="back-button" data-action="home" aria-label="بازگشت به خانه">← خانه</button><div class="quiz-progress"><span>${info.icon} ${info.title}</span><span>مرحلهٔ ${persianNumber(stage)} از ۲۰</span></div><span class="quiz-stars">★ ${persianNumber(data.worlds[this.activeWorld].stars)}</span></div><div class="quiz-card" style="--world:${info.color}"><div class="quiz-heading"><span class="quiz-mascot" aria-hidden="true">${this.mascotEmoji()}</span><div><span class="eyebrow">${info.title}</span><h1>${question.prompt}</h1></div><button class="speak-button" data-action="speak" aria-label="شنیدن راهنما">🔊</button></div>${countObjects}${questionVisual(question)}<div class="answer-grid" aria-label="گزینه‌های پاسخ">${options}</div>${feedback || '<p class="gentle-hint">هر وقت آماده‌ای، یکی از جواب‌ها را لمس کن.</p>'}</div><div class="quiz-footer"><span>پیشرفتت همین‌جا ذخیره می‌شود</span><span>اشتباه کردن بخشی از یادگیری است</span></div></section>`
  }

  private mascotEmoji(): string {
    return ({ numbers: '🐒', counting: '🐇', addition: '🐻', subtraction: '🦉', wisdom: '🦉' } as Record<WorldId, string>)[this.activeWorld]
  }

  private gateMarkup(): string {
    return `<section class="parent-gate"><div class="parent-card"><span class="parent-lock">⌑</span><span class="eyebrow">بخش مخصوص بزرگ‌ترها</span><h1>یک پرسش کوتاه</h1><p>برای باز کردن گزارش والدین، جواب این جمع را وارد کنید:</p><form data-parent-gate><label for="gate-answer" class="gate-question">${this.gateQuestion}</label><input id="gate-answer" name="gate-answer" type="text" inputmode="numeric" autocomplete="off" aria-label="پاسخ جمع" required><button class="primary-button" type="submit">ورود به پنل</button></form>${this.gateError ? `<p class="gate-error" role="alert">${this.gateError}</p>` : ''}<button class="text-button" data-action="back-to-home">بازگشت به خانه</button></div></section>`
  }

  private parentsMarkup(data: ProgressData): string {
    const accuracyAll = accuracy(data.totalCorrect, data.totalAttempts)
    const suggested = recommendation(data)
    return `<section class="parents-screen"><div class="parent-panel-heading"><div><span class="eyebrow">گزارش روی همین دستگاه</span><h1>پنل والدین</h1><p>بدون نام، حساب کاربری یا ارسال داده به اینترنت.</p></div><button class="back-button" data-action="back-to-home">بازگشت</button></div><div class="summary-grid"><article class="summary-card"><span>تمرین‌ها</span><b>${persianNumber(data.totalAttempts)}</b><small>انجام‌شده</small></article><article class="summary-card"><span>درستی پاسخ‌ها</span><b>${persianNumber(accuracyAll)}٪</b><small>از کل تمرین‌ها</small></article><article class="summary-card"><span>زمان یادگیری</span><b>${formatDuration(data.totalSeconds)}</b><small>در این دستگاه</small></article><article class="summary-card"><span>ستاره‌ها</span><b>${persianNumber(WORLD_IDS.reduce((sum, id) => sum + data.worlds[id].stars, 0))}</b><small>برای پاسخ درست</small></article></div><div class="parent-content-grid"><section class="report-card"><h2>پیشرفت در جهان‌ها</h2><div class="report-list">${WORLD_IDS.map(id => {
      const info = WORLD_INFO[id], p = data.worlds[id]
      const percent = accuracy(p.correct, p.attempts)
      return `<div class="report-row"><span class="report-icon" style="--world:${info.color}">${info.icon}</span><div class="report-details"><b>${info.title}</b><div class="progress-rail"><i style="width:${(p.stage / 20) * 100}%;background:${info.color}"></i></div><small>مرحلهٔ ${persianNumber(p.stage)} از ۲۰ · ${persianNumber(p.attempts)} تمرین · ${persianNumber(percent)}٪ پاسخ درست</small></div><span class="report-score">${p.completed ? '✓' : `${persianNumber(p.stage)}/۲۰`}</span></div>`
    }).join('')}</div></section><section class="settings-card"><h2>پیشنهاد تمرین</h2><p class="recommendation-text">${suggested.text}</p><button class="soft-button" data-action="practice-recommendation">رفتن به ${WORLD_INFO[suggested.world].title} ←</button><h2 class="settings-title">تنظیم تمرین</h2><label class="setting-label">بیشترین عدد</label><div class="choice-row">${([20, 50, 100, 1000] as const).map(n => `<button class="setting-choice ${data.rangeMax === n ? 'is-selected' : ''}" data-range="${n}" aria-pressed="${data.rangeMax === n}">${persianNumber(n)}</button>`).join('')}</div><label class="setting-label">روش تمرین</label><div class="difficulty-options">${([['guided', 'راهنمای بیشتر'], ['balanced', 'متعادل'], ['challenge', 'چالشی']] as const).map(([key, label]) => `<button class="difficulty-choice ${data.difficulty === key ? 'is-selected' : ''}" data-difficulty="${key}" aria-pressed="${data.difficulty === key}">${label}</button>`).join('')}</div><p class="settings-note">سطح هر جهان با پاسخ‌های پیاپی به‌آرامی تنظیم می‌شود؛ روش انتخابی کمک یا چالش بیشتری اضافه می‌کند.</p></section></div><p class="privacy-note">پیشرفت، زمان و تنظیمات فقط در حافظهٔ محلی مرورگر این دستگاه ذخیره می‌شوند.</p></section>`
  }
}
