import { describe, expect, it } from 'vitest'
import { defaultProgress, difficultyTier, parseProgress, ProgressStore, recordAnswer, recommendation } from '../src/education/progress'

describe('local educational progress', () => {
  it('advances only for correct answers and rewards without penalizing retries', () => {
    let state = defaultProgress()
    state = recordAnswer(state, 'numbers', false)
    expect(state.worlds.numbers.stage).toBe(1)
    expect(state.worlds.numbers.stars).toBe(0)
    expect(state.worlds.numbers.coins).toBe(0)
    state = recordAnswer(state, 'numbers', true)
    expect(state.worlds.numbers.stage).toBe(2)
    expect(state.worlds.numbers.stars).toBe(1)
    expect(state.worlds.numbers.coins).toBe(5)
    expect(state.totalAttempts).toBe(2)
    expect(state.totalCorrect).toBe(1)
  })

  it('raises difficulty gradually and eases it after repeated misses', () => {
    let state = defaultProgress()
    state = recordAnswer(state, 'addition', true)
    state = recordAnswer(state, 'addition', true)
    state = recordAnswer(state, 'addition', true)
    expect(state.worlds.addition.adaptiveTier).toBe(1)
    expect(difficultyTier(state.worlds.addition, 'balanced')).toBe(1)
    state = recordAnswer(state, 'addition', false)
    state = recordAnswer(state, 'addition', false)
    expect(state.worlds.addition.adaptiveTier).toBe(0)
    expect(state.worlds.addition.stage).toBe(4)
  })

  it('caps all five worlds at twenty stages', () => {
    let state = defaultProgress()
    state.worlds.counting = { ...state.worlds.counting, stage: 20 }
    state = recordAnswer(state, 'counting', true)
    expect(state.worlds.counting.stage).toBe(20)
    expect(state.worlds.counting.completed).toBe(true)
  })

  it('keeps local settings within supported values and recovers corrupt data', () => {
    const storage = new Map<string, string>()
    const stub = { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) }
    const store = new ProgressStore(stub)
    store.setPreferences({ rangeMax: 1000, difficulty: 'challenge' })
    expect(parseProgress(storage.values().next().value ?? null).rangeMax).toBe(1000)
    expect(parseProgress('{bad json').totalAttempts).toBe(0)
  })

  it('suggests a low-performing topic only after enough practice', () => {
    let state = defaultProgress()
    expect(recommendation(state).world).toBe('numbers')
    for (let i = 0; i < 4; i++) state = recordAnswer(state, 'counting', i === 0)
    expect(recommendation(state).world).toBe('counting')
  })
})
