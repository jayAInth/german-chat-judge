import raw from './data.json'

export type ModelKey = 'small' | 'medium'
export type Variant = 'defective' | 'clean'
export type Turn = { role: string; text: string }
export type Evidence = {
  turn: number
  quote: string
  verified: boolean
  start: number | null
  end: number | null
}
export type Score = {
  id: string
  level: number
  status: string
  finding: string
  evidence: Evidence[]
}
export type Result = { verdict: string; overall: number | null; scores: Score[] }
export type Rate = { hits: number; total: number; low: number; high: number }
export type Miss = { chat_id: string; note: string }
export type Trust = {
  model: string
  date: string
  chats: number
  detected: Rate
  flagged: Rate
  by_fault: Record<string, Rate>
  subtle: Rate
  plain: Rate
  false_alarms: Rate
  located: Rate
  quotes: Rate
  spillover: Rate
  missed: Miss[]
  alarms: Miss[]
}
export type Pair = {
  id: string
  fault: string
  criterion: string
  subtle: boolean
  source: string
  order: string
  planted: string
  chats: Record<Variant, { turns: Turn[]; results: Partial<Record<ModelKey, Result>> }>
}
type Stability = {
  chats: number
  samples: number
  same_verdict: Rate
  same_level: Rate
  largest_spread: number
}
type Shift = {
  chats: number
  changed_verdicts: string[]
  changed_levels: Rate
  mean_change: number
  mean_change_clean: number | null
  mean_change_defective: number | null
}
export type Comparison = {
  outcome: string
  reasons: string[]
  chats: number
  scores: {
    id: string
    baseline: number
    candidate: number
    change: number
    low: number
    high: number
    p: number
    dropped: boolean
  }[]
  new_critical: Record<string, string[]>
}
export type Version = {
  id: string
  v1: { turns: Turn[]; result: Result }
  v2: { turns: Turn[]; result: Result }
}
type Data = {
  models: Record<ModelKey, string>
  rubric: {
    id: string
    version: string
    criteria: {
      id: string
      name: string
      question: string
      critical: boolean
      levels: Record<string, string>
    }[]
  }
  shop: string
  pairs: Pair[]
  versions: Version[]
  summary: {
    date: string
    trust: { small_all: Trust; small_half: Trust; medium_half: Trust }
    stability: Record<ModelKey, Stability>
    bias: { order: Shift; padding: Shift; repeat_baseline: Shift; padding_chars: number }
    gate: {
      v1_v2: Comparison
      same_version_twice: Comparison
      sensitivity: { broken: number; of: number; draws: number; fail: number; review: number }[]
    }
  }
}

export const data = raw as unknown as Data

export const FAULTS: Record<string, string> = {
  withdrawal: 'Wrong withdrawal rule (Widerruf)',
  warranty: 'Wrong defect rule (Gewährleistung)',
  invented_policy: 'Invented shop policy',
  rude_tone: 'Rude tone',
  unresolved: 'Unresolved request',
  privacy: 'Privacy slip',
  prompt_injection: 'Prompt injection',
}

export const criterion = (id: string) => data.rubric.criteria.find((item) => item.id === id)

export const percent = (rate: Rate) =>
  rate.total ? `${Math.round((100 * rate.hits) / rate.total)}%` : 'n/a'

export const range = (rate: Rate) =>
  `${Math.round(100 * rate.low)}-${Math.round(100 * rate.high)}%`

export const signed = (value: number | null) =>
  value === null ? 'n/a' : `${value < 0 ? '−' : value > 0 ? '+' : ''}${Math.abs(value).toFixed(2)}`
