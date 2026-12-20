import type { Action, Match, TeamId } from './types'
import { SHOTS } from './types'

export interface Parsed {
  team: TeamId | null
  num: number | null
  action: Action | null
  detail: string
  flags: string[]
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20, 'twenty one': 21, 'twenty two': 22, 'twenty three': 23,
  'twenty four': 24, 'twenty five': 25, 'twenty six': 26, 'twenty seven': 27, 'twenty eight': 28,
  'twenty nine': 29, thirty: 30,
}

export function normalise(text: string): string {
  let s = ' ' + text.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9\s-]/g, ' ').replace(/-/g, ' ') + ' '
  s = s.replace(/\s+/g, ' ')
  s = s.replace(/ sixty five /g, ' 65 ')
  // Longest number phrases first, so "twenty one" is not read as 20 then 1.
  const words = Object.keys(NUMBER_WORDS).sort((a, b) => b.length - a.length)
  for (const w of words) s = s.split(' ' + w + ' ').join(' ' + NUMBER_WORDS[w] + ' ')
  return s
}

function has(s: string, re: RegExp) {
  return re.test(s)
}

/** Works out the action and its detail from the words alone. */
export function parseAction(s: string): { action: Action | null; detail: string } {
  const src =
    has(s, / 65 /) ? '65'
    : has(s, / (penalty|pen) /) ? 'Penalty'
    : has(s, / (sideline|side line|line ball|cut) /) ? 'Sideline'
    : has(s, / free /) ? 'Free'
    : 'Play'

  if (has(s, / puck ?outs? | puck out /)) {
    const lost = has(s, / (lost|lose|theirs|broke|conceded) /)
    return { action: 'Puckout', detail: lost ? 'Lost' : 'Won' }
  }
  if (has(s, / (yellow) /)) return { action: 'Yellow card', detail: '' }
  if (has(s, / (black card) /)) return { action: 'Black card', detail: '' }
  if (has(s, / (red card|sent off) /)) return { action: 'Red card', detail: '' }
  if (has(s, / (goal|net|green flag) /)) return { action: 'Goal', detail: src }
  if (has(s, / (point|points|over the bar|white flag|tapped over|tap over) /)) return { action: 'Point', detail: src }
  if (has(s, / (wide|wides|missed|miss) /)) return { action: 'Wide', detail: src }
  if (has(s, / (post|upright|crossbar) /)) return { action: 'Post', detail: src }
  if (has(s, / (dropped short|short) /)) return { action: 'Short', detail: src }
  if (has(s, / (turnover lost|lost possession|gave it away|coughed|lost it|dispossessed by) /)) return { action: 'Turnover lost', detail: '' }
  if (has(s, / (turnover|turnovers|dispossessed|dispossess|won it back|won back|intercept|intercepted|interception) /)) return { action: 'Turnover won', detail: '' }
  if (has(s, / (hook|hooked|hooks) /)) return { action: 'Hook', detail: '' }
  if (has(s, / (block|blocked|blocks) /)) return { action: 'Block', detail: '' }
  if (has(s, / (tackle|tackled|tackles) /)) return { action: 'Tackle', detail: '' }
  if (has(s, / (free conceded|conceded a free|gave away a free|fouled him|gave away) /)) return { action: 'Free conceded', detail: '' }
  if (has(s, / (free won|won a free|fouled|free to|free in) /) || has(s, / free /)) return { action: 'Free won', detail: '' }
  if (has(s, / (save|saved|saves|stopped) /)) return { action: 'Saved', detail: src }
  return { action: null, detail: '' }
}

export function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)])
  for (let j = 1; j <= n; j++) d[0][j] = j
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[m][n]
}

function teamWords(name: string, short: string): string[] {
  const w = [name.toLowerCase(), short.toLowerCase()]
  return w.filter(Boolean)
}

export function tracked(match: Match, t: TeamId) {
  return match.track === 'both' || match.track === t
}

/** Turns one spoken call into an event's who and what. */
export function parseCall(text: string, match: Match): Parsed {
  const s = normalise(text)
  const flags: string[] = []
  let { action, detail } = parseAction(s)

  // Which team was named?
  let team: TeamId | null = null
  for (const t of ['A', 'B'] as TeamId[]) {
    const tm = match.teams[t]
    if (teamWords(tm.name, tm.short).some(w => w && s.includes(' ' + w + ' '))) team = t
  }

  // A surname from a tracked team's sheet?
  let num: number | null = null
  const tokens = s.trim().split(' ')
  let best: { t: TeamId; num: number; d: number } | null = null
  for (const t of ['A', 'B'] as TeamId[]) {
    if (!tracked(match, t)) continue
    if (team && team !== t) continue
    for (const p of match.teams[t].players) {
      const parts = p.name.toLowerCase().replace(/[^a-z\s]/g, '').split(/\s+/).filter(x => x.length > 1)
      const surname = parts[parts.length - 1]
      if (!surname) continue
      for (const tok of tokens) {
        if (tok.length < 3) continue
        const d = levenshtein(tok, surname)
        const allowed = surname.length >= 7 ? 2 : surname.length >= 5 ? 1 : 0
        if (d <= allowed && (!best || d < best.d)) best = { t, num: p.num, d }
      }
    }
  }
  if (best) {
    team = best.t
    num = best.num
    if (best.d > 0) flags.push('Name heard slightly differently. Check the player.')
  }

  // A jersey number? Ignore the 65 when it is the shot source.
  if (num === null) {
    const nums = tokens.filter(x => /^\d{1,2}$/.test(x)).map(Number).filter(n => !(n === 65 && detail === '65') && n >= 1 && n <= 40)
    if (nums.length) {
      num = nums[0]
      if (!team) {
        if (match.track !== 'both') team = match.track
        else flags.push('Number heard but no team. Check the team.')
      }
    }
  }

  if (!team && match.track !== 'both' && num === null && action) {
    flags.push('No player or team heard.')
  }

  // A team tracked at team level keeps only the limited set, with no player.
  if (team && !tracked(match, team)) {
    num = null
  } else if (team && num === null && action) {
    flags.push('No player named.')
  }

  if (!action) flags.push('Could not work out the action.')
  if (action === 'Saved' && num === 1) action = 'Save'
  if (action && !SHOTS.includes(action) && action !== 'Puckout') detail = ''
  return { team, num, action, detail, flags }
}
