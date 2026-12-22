import { describe, expect, it } from 'vitest'
import { createQuestion, getComparisonQuestion, numberWords, persianNumber } from '../src/education/math'

const fixed = (value: number) => () => value

describe('Persian math questions', () => {
  it('formats Persian digits and number words through one thousand', () => {
    expect(persianNumber(204)).toBe('۲۰۴')
    expect(numberWords(0)).toBe('صفر')
    expect(numberWords(18)).toBe('هجده')
    expect(numberWords(342)).toBe('سیصد و چهل و دو')
    expect(numberWords(1000)).toBe('هزار')
  })

  it('creates bounded, unique options for every world', () => {
    for (const world of ['numbers', 'counting', 'addition', 'subtraction', 'wisdom'] as const) {
      const question = createQuestion(world, 7, 100, 1, fixed(0.4))
      expect(question.choices).toHaveLength(4)
      expect(new Set(question.choices).size).toBe(4)
      expect(question.choices).toContain(question.answer)
      expect(question.answer).toBeGreaterThanOrEqual(0)
      expect(question.answer).toBeLessThanOrEqual(100)
    }
  })

  it('always keeps comparison options unique and includes the larger answer', () => {
    const question = getComparisonQuestion(4, 50, fixed(0.2))
    expect(new Set(question.choices).size).toBe(question.choices.length)
    expect(question.choices).toContain(question.answer)
  })

  it('keeps subtraction nonnegative and records its visual operands', () => {
    const question = createQuestion('subtraction', 10, 100, 1, Math.random)
    expect(question.answer).toBeGreaterThanOrEqual(0)
    expect(question.visual?.operation).toBe('−')
    expect(question.visual!.left - question.visual!.right).toBe(question.answer)
  })
})
