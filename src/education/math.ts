export type WorldId = 'numbers' | 'counting' | 'addition' | 'subtraction' | 'wisdom'

export type Question = {
  world: WorldId
  prompt: string
  answer: number
  choices: number[]
  hint: string
  objects?: string[]
  word?: string
  visual?: { left: number; right: number; operation: '+' | '−' }
}

export const WORLD_INFO: Record<WorldId, { title: string; subtitle: string; icon: string; color: string }> = {
  numbers: { title: 'جنگل اعداد', subtitle: 'عددها را کشف کن', icon: '🌿', color: '#55b86b' },
  counting: { title: 'شهر شمارش', subtitle: 'با هم بشماریم', icon: '🍎', color: '#f5a742' },
  addition: { title: 'سرزمین جمع', subtitle: 'عددها را کنار هم بگذار', icon: '✨', color: '#8b79e8' },
  subtraction: { title: 'جزیره تفریق', subtitle: 'چند تا باقی می‌ماند؟', icon: '🏝️', color: '#45b8c4' },
  wisdom: { title: 'قصر هوش ریاضی', subtitle: 'الگو را کامل کن', icon: '🏰', color: '#e7799c' },
}

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹'
const formatter = new Intl.NumberFormat('fa-IR', { useGrouping: false, maximumFractionDigits: 0 })
export function persianNumber(value: number): string {
  return formatter.format(Math.trunc(value)).replace(/\u200e/g, '')
}

const units = ['صفر', 'یک', 'دو', 'سه', 'چهار', 'پنج', 'شش', 'هفت', 'هشت', 'نه']
const teens = ['ده', 'یازده', 'دوازده', 'سیزده', 'چهارده', 'پانزده', 'شانزده', 'هفده', 'هجده', 'نوزده']
const tens = ['', '', 'بیست', 'سی', 'چهل', 'پنجاه', 'شصت', 'هفتاد', 'هشتاد', 'نود']
const hundreds = ['', 'یکصد', 'دویست', 'سیصد', 'چهارصد', 'پانصد', 'ششصد', 'هفتصد', 'هشتصد', 'نهصد']
export function numberWords(value: number): string {
  const n = Math.max(0, Math.min(1000, Math.trunc(value)))
  if (n === 1000) return 'هزار'
  if (n < 10) return units[n]
  if (n < 20) return teens[n - 10]
  if (n < 100) return [tens[Math.floor(n / 10)], n % 10 ? units[n % 10] : ''].filter(Boolean).join(' و ')
  return [hundreds[Math.floor(n / 100)], n % 100 ? numberWords(n % 100) : ''].filter(Boolean).join(' و ')
}

const fruits = ['🍎', '🍊', '🍐', '⭐', '🧸', '⚽', '🐞', '🌼']
type Random = () => number
const randInt = (random: Random, min: number, max: number) => min + Math.floor(random() * (max - min + 1))

function makeChoices(answer: number, random: Random, min = 0, max = 1000): number[] {
  const candidates = new Set<number>([answer])
  let attempts = 0
  while (candidates.size < 4 && attempts < 80) {
    attempts += 1
    const radius = Math.max(2, Math.min(12, Math.round((max - min) / 8)))
    const delta = randInt(random, 1, radius) * (random() < 0.5 ? -1 : 1)
    const candidate = Math.max(min, Math.min(max, answer + delta))
    if (candidate !== answer) candidates.add(candidate)
  }
  for (let n = min; candidates.size < 4 && n <= max; n += 1) if (n !== answer) candidates.add(n)
  return [...candidates].sort(() => random() - 0.5)
}

export function createQuestion(
  world: WorldId,
  stage: number,
  rangeMax: number,
  tier: number,
  random: Random = Math.random,
): Question {
  const safeStage = Math.max(1, Math.min(20, Math.floor(stage)))
  const ceiling = Math.max(10, Math.min(1000, Math.floor(rangeMax)))
  const safeTier = Math.max(0, Math.min(4, Math.floor(tier)))
  const levelLimit = Math.max(9, Math.min(ceiling, Math.ceil((ceiling * safeStage) / 20) + safeTier * 5))

  if (world === 'counting') {
    const amount = randInt(random, 1, Math.max(5, Math.min(15, 4 + safeStage + safeTier)))
    const emoji = fruits[randInt(random, 0, fruits.length - 1)]
    return {
      world, prompt: `تعداد ${emoji === '🍎' ? 'سیب‌ها' : emoji === '⭐' ? 'ستاره‌ها' : 'شکل‌ها'} چند تاست؟`,
      answer: amount, choices: makeChoices(amount, random, 0, 20), hint: 'یکی‌یکی بشمار؛ هر شکل را فقط یک بار حساب کن.',
      objects: Array.from({ length: amount }, () => emoji),
    }
  }

  if (world === 'addition') {
    const maxOperand = Math.max(5, Math.min(levelLimit, safeStage < 6 ? 9 : safeStage < 13 ? 30 : ceiling))
    const a = randInt(random, 0, maxOperand)
    const b = randInt(random, 0, Math.min(maxOperand, ceiling - a))
    const answer = a + b
    return { world, prompt: `${persianNumber(a)} + ${persianNumber(b)} = ؟`, answer, choices: makeChoices(answer, random, 0, ceiling), hint: `${persianNumber(a)} تا را با ${persianNumber(b)} تای دیگر جمع کن.`, word: numberWords(answer), visual: { left: a, right: b, operation: '+' } }
  }

  if (world === 'subtraction') {
    const maxOperand = Math.max(5, Math.min(levelLimit, safeStage < 6 ? 9 : safeStage < 13 ? 30 : ceiling))
    const a = randInt(random, 1, maxOperand)
    const b = randInt(random, 0, a)
    const answer = a - b
    return { world, prompt: `${persianNumber(a)} − ${persianNumber(b)} = ؟`, answer, choices: makeChoices(answer, random, 0, ceiling), hint: `از ${persianNumber(a)} تا، ${persianNumber(b)} تا کم کن.`, word: numberWords(answer), visual: { left: a, right: b, operation: '−' } }
  }

  if (world === 'wisdom') {
    const stepSize = randInt(random, 1, Math.max(2, Math.min(8, safeStage + safeTier)))
    const a = randInt(random, 0, Math.max(0, Math.min(levelLimit, ceiling) - stepSize))
    const answer = a + stepSize
    const start = Math.max(0, a - stepSize * 2)
    return {
      world, prompt: `الگو را کامل کن:  ${persianNumber(start)} ، ${persianNumber(start + stepSize)} ، ${persianNumber(a)} ، ؟`,
      answer, choices: makeChoices(answer, random, 0, ceiling),
      hint: `فاصلهٔ عددها را پیدا کن؛ هر بار ${persianNumber(stepSize)} تا اضافه می‌شود.`, word: numberWords(answer),
    }
  }

  const answer = randInt(random, 0, Math.min(ceiling, levelLimit))
  return {
    world, prompt: `واژهٔ «${numberWords(answer)}» را به عدد تبدیل کن:`, answer,
    choices: makeChoices(answer, random, 0, ceiling), hint: `عدد ${numberWords(answer)} را روی گزینه‌ها پیدا کن.`, word: numberWords(answer),
  }
}

export function getComparisonQuestion(stage: number, rangeMax: number, random: Random = Math.random): Question {
  const max = Math.max(20, Math.min(rangeMax, stage * 10 + 10))
  const a = randInt(random, 0, max)
  let b = randInt(random, 0, max)
  if (a === b) b = (b + 1) % (max + 1)
  const answer = Math.max(a, b)
  const choices = new Set<number>([a, b])
  let attempts = 0
  while (choices.size < 3 && attempts < 32) {
    choices.add(randInt(random, 0, max))
    attempts += 1
  }
  for (let n = 0; choices.size < 3 && n <= max; n += 1) choices.add(n)
  return { world: 'wisdom', prompt: `کدام عدد بزرگ‌تر است؟  ${persianNumber(a)}  یا  ${persianNumber(b)}`, answer, choices: [...choices].sort(() => random() - 0.5), hint: 'عددها را با هم مقایسه کن؛ عددی که مقدار بیشتری دارد بزرگ‌تر است.', word: numberWords(answer) }
}

export const PERSIAN_DIGIT_GLYPHS = PERSIAN_DIGITS
