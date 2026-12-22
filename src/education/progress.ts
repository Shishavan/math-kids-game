import { WORLD_INFO, type WorldId } from './math'

export type DifficultyMode = 'guided' | 'balanced' | 'challenge'
export type WorldProgress = {
  stage: number
  completed: boolean
  attempts: number
  correct: number
  streak: number
  missesInRow: number
  adaptiveTier: number
  stars: number
  coins: number
  history: boolean[]
}
export type ProgressData = {
  version: 1
  rangeMax: 20 | 50 | 100 | 1000
  difficulty: DifficultyMode
  muted: boolean
  totalAttempts: number
  totalCorrect: number
  totalSeconds: number
  worlds: Record<WorldId, WorldProgress>
}

export const PROGRESS_KEY = 'adadworld.progress.v1'
export const WORLD_IDS = Object.keys(WORLD_INFO) as WorldId[]
const RANGE_LIMITS = [20, 50, 100, 1000] as const
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, Math.floor(n)))

function freshWorld(): WorldProgress {
  return { stage: 1, completed: false, attempts: 0, correct: 0, streak: 0, missesInRow: 0, adaptiveTier: 0, stars: 0, coins: 0, history: [] }
}

export function defaultProgress(): ProgressData {
  return {
    version: 1, rangeMax: 100, difficulty: 'balanced', muted: false,
    totalAttempts: 0, totalCorrect: 0, totalSeconds: 0,
    worlds: Object.fromEntries(WORLD_IDS.map(id => [id, freshWorld()])) as Record<WorldId, WorldProgress>,
  }
}

function parseWorld(value: unknown): WorldProgress {
  const base = freshWorld()
  if (!value || typeof value !== 'object') return base
  const v = value as Partial<WorldProgress>
  const history = Array.isArray(v.history) ? v.history.filter(x => typeof x === 'boolean').slice(-20) : []
  return {
    stage: clamp(Number(v.stage) || 1, 1, 20),
    completed: v.completed === true,
    attempts: clamp(Number(v.attempts) || 0, 0, 1_000_000),
    correct: clamp(Number(v.correct) || 0, 0, 1_000_000),
    streak: clamp(Number(v.streak) || 0, 0, 1000),
    missesInRow: clamp(Number(v.missesInRow) || 0, 0, 1000),
    adaptiveTier: clamp(Number(v.adaptiveTier) || 0, 0, 4),
    stars: clamp(Number(v.stars) || 0, 0, 1_000_000),
    coins: clamp(Number(v.coins) || 0, 0, 1_000_000),
    history,
  }
}

export function parseProgress(raw: string | null): ProgressData {
  const base = defaultProgress()
  if (!raw) return base
  try {
    const value: unknown = JSON.parse(raw)
    if (!value || typeof value !== 'object' || Array.isArray(value)) return base
    const v = value as Partial<ProgressData>
    if (v.version !== 1) return base
    const worlds = (v.worlds && typeof v.worlds === 'object' ? v.worlds : {}) as Partial<Record<WorldId, unknown>>
    const rangeMax = RANGE_LIMITS.find(n => n === v.rangeMax) ?? base.rangeMax
    const difficulty: DifficultyMode = v.difficulty === 'guided' || v.difficulty === 'challenge' ? v.difficulty : 'balanced'
    return {
      version: 1, rangeMax, difficulty, muted: v.muted === true,
      totalAttempts: clamp(Number(v.totalAttempts) || 0, 0, 10_000_000),
      totalCorrect: clamp(Number(v.totalCorrect) || 0, 0, 10_000_000),
      totalSeconds: clamp(Number(v.totalSeconds) || 0, 0, 100_000_000),
      worlds: Object.fromEntries(WORLD_IDS.map(id => [id, parseWorld(worlds[id])])) as Record<WorldId, WorldProgress>,
    }
  } catch {
    return base
  }
}

export function recordAnswer(data: ProgressData, world: WorldId, correct: boolean): ProgressData {
  const current = data.worlds[world]
  const streak = correct ? current.streak + 1 : 0
  const missesInRow = correct ? 0 : current.missesInRow + 1
  const adaptiveTier = correct
    ? Math.min(4, current.adaptiveTier + (streak > 0 && streak % 3 === 0 ? 1 : 0))
    : Math.max(0, current.adaptiveTier - (missesInRow >= 2 ? 1 : 0))
  const stage = correct ? Math.min(20, current.stage + 1) : current.stage
  const updated: WorldProgress = {
    ...current,
    stage,
    completed: current.completed || (correct && current.stage >= 20),
    attempts: current.attempts + 1,
    correct: current.correct + (correct ? 1 : 0),
    streak,
    missesInRow,
    adaptiveTier,
    stars: current.stars + (correct ? 1 : 0),
    coins: current.coins + (correct ? 5 : 0),
    history: [...current.history, correct].slice(-20),
  }
  return {
    ...data,
    totalAttempts: data.totalAttempts + 1,
    totalCorrect: data.totalCorrect + (correct ? 1 : 0),
    worlds: { ...data.worlds, [world]: updated },
  }
}

export function difficultyTier(world: WorldProgress, mode: DifficultyMode): number {
  const offset = mode === 'guided' ? -1 : mode === 'challenge' ? 1 : 0
  return clamp(world.adaptiveTier + offset, 0, 4)
}

export function accuracy(correct: number, attempts: number): number {
  return attempts === 0 ? 0 : Math.round((correct / attempts) * 100)
}

export function recommendation(data: ProgressData): { world: WorldId; text: string } {
  const practiced = WORLD_IDS.filter(id => data.worlds[id].attempts >= 3)
  if (!practiced.length) return { world: 'numbers', text: 'از جنگل اعداد شروع کنید؛ تمرین‌های کوتاه، پایهٔ یادگیری را می‌سازند.' }
  const weakest = practiced.sort((a, b) => accuracy(data.worlds[a].correct, data.worlds[a].attempts) - accuracy(data.worlds[b].correct, data.worlds[b].attempts))[0]
  const title = WORLD_INFO[weakest].title
  return { world: weakest, text: `برای تمرین بیشتر، چند نوبت کوتاه در «${title}» بازی کنید.` }
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>
export class ProgressStore {
  data: ProgressData
  private pendingSeconds = 0
  constructor(private readonly storage: StorageLike | undefined = globalThis.localStorage) {
    let raw: string | null = null
    try { raw = this.storage?.getItem(PROGRESS_KEY) ?? null } catch { raw = null }
    this.data = parseProgress(raw)
  }
  answer(world: WorldId, correct: boolean): void { this.commit(recordAnswer(this.data, world, correct)) }
  setPreferences(patch: Partial<Pick<ProgressData, 'rangeMax' | 'difficulty' | 'muted'>>): void {
    this.commit({ ...this.data, ...patch })
  }
  addTime(seconds: number): void {
    if (Number.isFinite(seconds) && seconds > 0) this.pendingSeconds += seconds
    if (this.pendingSeconds >= 15) this.flushTime()
  }
  flushTime(): void {
    const wholeSeconds = Math.floor(this.pendingSeconds)
    if (!wholeSeconds) return
    this.pendingSeconds -= wholeSeconds
    this.commit({ ...this.data, totalSeconds: this.data.totalSeconds + wholeSeconds })
  }
  private commit(next: ProgressData): void {
    this.data = next
    try { this.storage?.setItem(PROGRESS_KEY, JSON.stringify(this.data)) } catch { /* Keep the current session usable when storage is unavailable. */ }
  }
}
