import type { Action, Match, TeamId } from './types'
import { SHOTS } from './types'
import { fold, nameParts, spokenForms } from './irish'

/** A word or phrase the mic keeps mishearing, and what was really said. */
export interface Taught {
  heard: string
  meant: string
}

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

/**
 * Common mishearings of the call words. Applied only to words that are not a
 * surname on the team sheet, so a player called White is still found.
 */
const SOUNDS_LIKE: Record<string, string> = {
  pint: 'point', paint: 'point', joint: 'point', pointe: 'point', appointment: 'point', poynt: 'point',
  white: 'wide', wild: 'wide', wade: 'wide', wired: 'wide', wise: 'wide', whyd: 'wide', wyatt: 'wide', wides: 'wide',
  hawk: 'hook', hawks: 'hook', hoop: 'hook', hooked: 'hook', hooks: 'hook', hug: 'hook', huck: 'hook', hok: 'hook',
  blog: 'block', bloke: 'block', blocks: 'block', bloc: 'block', blocked: 'block', blot: 'block',
  tickle: 'tackle', tackled: 'tackle', tackles: 'tackle', tactical: 'tackle', taco: 'tackle',
  pocket: 'puckout', pukeout: 'puckout', puckouts: 'puckout', puck: 'puckout', pucked: 'puckout',
  gold: 'goal', goals: 'goal', gaol: 'goal', gall: 'goal', bowl: 'goal',
  safe: 'save', saves: 'save', safed: 'saved',
  turnovers: 'turnover', turner: 'turnover',
  posed: 'post', poste: 'post', posts: 'post',
}
const SOUNDS_LIKE_PAIRS: Record<string, string> = {
  'puke out': 'puckout', 'park out': 'puckout', 'pack out': 'puckout', 'pick out': 'puckout', 'book out': 'puckout',
  'buck out': 'puckout', 'put out': 'puckout', 'pock out': 'puckout', 'puck out': 'puckout', 'puck outs': 'puckout',
  'turn over': 'turnover', 'torn over': 'turnover', 'turned over': 'turnover', 'tern over': 'turnover',
  'why did': 'wide', 'side lime': 'sideline', 'sign line': 'sideline', 'sideline': 'sideline',
  'free 1': 'free won', 'free run': 'free won', '3 won': 'free won',
}

const CALL_WORDS = new Set(('point points goal goals wide wides puckout puckouts puck out turnover turnovers hook hooked block blocked tackle tackled ' +
  'free frees won lost conceded save saved saves post short sideline line ball cut penalty pen yellow black red card sent off over the bar a an ' +
  'from of to in by his her it and number no shot play white flag green net upright crossbar dropped missed miss gave away fouled lose broke theirs').split(' '))

const KEYWORDS = ['point', 'wide', 'hook', 'block', 'tackle', 'goal', 'puckout', 'turnover', 'save', 'post', 'short']

/** A rough sound key: keeps the consonant shape of a word, so "gill on" and "Gillane" match. */
export function soundKey(word: string): string {
  let w = word.toLowerCase().replace(/[^a-z]/g, '')
  if (!w) return ''
  w = w.replace(/^kn/, 'n').replace(/^wr/, 'r').replace(/^mc/, 'mac')
    .replace(/ph/g, 'f').replace(/gh/g, '').replace(/th/g, 't').replace(/dh|bh|mh/g, 'v')
    .replace(/ck|c|q/g, 'k').replace(/x/g, 'ks').replace(/z/g, 's').replace(/v/g, 'f')
  const first = /[aeiouy]/.test(w[0]) ? 'a' : w[0]
  const rest = w.slice(1).replace(/[aeiouyhw]/g, '')
  return (first + rest).replace(/(.)\1+/g, '$1')
}

/** Every word on the team sheets, so a player called White or Block is not read as a call word. */
function surnames(match: Match): Set<string> {
  const out = new Set<string>()
  for (const t of ['A', 'B'] as TeamId[])
    for (const p of match.teams[t].players) for (const w of fold(p.name).split(' ')) if (w.length > 1) out.add(w)
  return out
}

interface NameForm { t: TeamId; num: number; form: string; key: string; base: number; first: boolean }

/** The spellings each player's surname (and first name, where no teammate shares it) may come back as. */
function nameForms(match: Match, teams: TeamId[]): NameForm[] {
  const out: NameForm[] = []
  for (const t of teams) {
    const players = match.teams[t].players.filter(p => p.name.trim())
    const firstCount = new Map<string, number>()
    for (const p of players) { const f = nameParts(p.name).first; if (f) firstCount.set(f, (firstCount.get(f) ?? 0) + 1) }
    for (const p of players) {
      const { first, surname } = nameParts(p.name)
      for (const f of spokenForms(surname)) out.push({ t, num: p.num, form: f, key: soundKey(f), base: surname.length, first: false })
      if (first && firstCount.get(first) === 1)
        for (const f of spokenForms(first)) out.push({ t, num: p.num, form: f, key: soundKey(f), base: first.length, first: true })
    }
  }
  return out
}

/** Applies taught words first, then the common mishearings, skipping real surnames. */
export function translate(s: string, match: Match, taught: Taught[] = []): string {
  let out = s
  for (const t of [...taught].sort((a, b) => b.heard.length - a.heard.length)) {
    const h = normalise(t.heard).trim(), m = normalise(t.meant).trim()
    if (h && m) out = out.split(' ' + h + ' ').join(' ' + m + ' ')
  }
  const names = surnames(match)
  for (const [h, m] of Object.entries(SOUNDS_LIKE_PAIRS)) out = out.split(' ' + h + ' ').join(' ' + m + ' ')
  out = ' ' + out.trim().split(' ').map(w => (!names.has(w) && SOUNDS_LIKE[w]) || w).join(' ') + ' '
  // Still no action word? Try words that sound like one.
  if (!parseAction(out).action) {
    out = ' ' + out.trim().split(' ').map(w => {
      if (names.has(w) || w.length < 3 || /\d/.test(w)) return w
      const k = soundKey(w)
      const hit = KEYWORDS.find(kw => soundKey(kw) === k && levenshtein(w, kw) <= 2)
      return hit ?? w
    }).join(' ') + ' '
  }
  return out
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
export function parseCall(text: string, match: Match, taught: Taught[] = []): Parsed {
  const s = translate(normalise(text), match, taught)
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
  // Single words, and pairs joined up, since the mic often splits a name ("gill on").
  // Call words ("point", "over the bar") are never read as part of a name.
  const sheet = surnames(match)
  const nameish = (w: string) => (sheet.has(w) || !CALL_WORDS.has(w)) && !/\d/.test(w)
  const grams: string[] = tokens.filter(nameish)
  for (let i = 0; i + 1 < tokens.length; i++) if (nameish(tokens[i]) && nameish(tokens[i + 1])) grams.push(tokens[i] + tokens[i + 1])
  let best: { t: TeamId; num: number; d: number } | null = null
  const teams = (['A', 'B'] as TeamId[]).filter(t => tracked(match, t) && (!team || team === t))
  for (const n of nameForms(match, teams)) {
    for (const g of grams) {
      if (g.length < 3 || /\d/.test(g)) continue
      let d = levenshtein(g, n.form)
      const allowed = n.base >= 7 ? 2 : n.base >= 5 ? 1 : 0
      if (d > allowed) {
        // Sounds the same? Accept it as a looser match.
        const near = n.key.length >= 2 && g.length >= 4 && soundKey(g) === n.key && d <= Math.max(2, Math.ceil(n.form.length / 2))
        if (!near) continue
        d = allowed + 1
      }
      // A surname wins a tie with a first name.
      const score = d + (n.first ? 0.5 : 0)
      if (!best || score < best.d) best = { t: n.t, num: n.num, d: score }
    }
  }
  if (best) {
    team = best.t
    num = best.num
    if (best.d >= 1) flags.push('Name heard slightly differently. Check the player.')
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

/** Of the browser's guesses for one call, picks the one that reads best as a call. */
export function bestGuess(guesses: string[], match: Match, taught: Taught[] = []): { text: string; parsed: Parsed } {
  let best: { text: string; parsed: Parsed; score: number } | null = null
  guesses.forEach((text, i) => {
    const p = parseCall(text, match, taught)
    // Prefer an action and a player; few flags; ties go to the browser's own order.
    const score = (p.action ? 4 : 0) + (p.num !== null ? 3 : 0) + (p.team ? 1 : 0) - p.flags.length - i * 0.1
    if (!best || score > best.score) best = { text, parsed: p, score }
  })
  const b = best as unknown as { text: string; parsed: Parsed } | null
  return b ?? { text: '', parsed: parseCall('', match, taught) }
}
