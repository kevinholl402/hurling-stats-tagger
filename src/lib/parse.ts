import type { Action, Match, TeamId } from './types'
import { LIMITED, SHOTS } from './types'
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
  // Fadas come off first: the mic sometimes writes "Seán", and the sheet is folded the same way.
  let s = ' ' + text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9\s-]/g, ' ').replace(/-/g, ' ') + ' '
  s = s.replace(/\s+/g, ' ')
  s = s.replace(/ sixty five /g, ' 65 ')
  // Longest number phrases first, so "twenty one" is not read as 20 then 1.
  const words = Object.keys(NUMBER_WORDS).sort((a, b) => b.length - a.length)
  for (const w of words) s = s.split(' ' + w + ' ').join(' ' + NUMBER_WORDS[w] + ' ')
  // "number tree", "number for": after "number" these can only be digits.
  s = s.replace(/ number (won|to|too|tree|free|for|fore|ate|sick|tin) /g, (_, w: string) => ` number ${NUMBER_SOUNDS[w]} `)
  s = s.replace(/ (\d{1,2})(st|nd|rd|th) /g, ' $1 ')
  return s
}

const NUMBER_SOUNDS: Record<string, number> = { won: 1, to: 2, too: 2, tree: 3, free: 3, for: 4, fore: 4, ate: 8, sick: 6, tin: 10 }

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
  'free 1': 'free won', 'free run': 'free won',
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
  // "3 won" on its own is "free won"; "number 3 won the puckout" is a player.
  if (!/ (number 3|puck|puckout|pocket|\w+ out) /.test(out)) out = out.replace(/ 3 won /g, ' free won ')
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
  // "Goal chance", "goal saved", "missed a goal": no goal was scored.
  const noGoal = has(s, / goal (chance|attempt|effort|shot) /) || has(s, / goal /) && has(s, / (saved|missed|miss|denied) /)
  if (noGoal && has(s, / (save|saved|saves|stopped|denied) /)) return { action: 'Saved', detail: src }
  if (!noGoal && has(s, / (goal|net|green flag) /)) return { action: 'Goal', detail: src }
  if (has(s, / (point|points|over the bar|white flag|tapped over|tap over) /)) return { action: 'Point', detail: src }
  if (has(s, / (wide|wides|missed|miss) /)) return { action: 'Wide', detail: src }
  if (has(s, / (post|upright|crossbar) /)) return { action: 'Post', detail: src }
  if (has(s, / (dropped short|short) /)) return { action: 'Short', detail: src }
  if (has(s, / (turnover lost|lost possession|gave it away|coughed|lost it|dispossessed by) /)) return { action: 'Turnover lost', detail: '' }
  if (has(s, / (turnover|turnovers|dispossessed|dispossess|won it back|won back|intercept|intercepted|interception) /)) return { action: 'Turnover won', detail: '' }
  if (has(s, / (hook|hooked|hooks) /)) return { action: 'Hook', detail: '' }
  if (has(s, / (block|blocked|blocks) /)) return { action: 'Block', detail: '' }
  if (has(s, / (tackle|tackled|tackles) /)) return { action: 'Tackle', detail: '' }
  if (has(s, / (free conceded|conceded|gave away|fouled him|free against|foul by|commits a foul) /)) return { action: 'Free conceded', detail: '' }
  if (has(s, / (free won|won a free|fouled|foul on|free to|free in) /) || has(s, / free /)) return { action: 'Free won', detail: '' }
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

/** Words in a club or county name that don't tell one team from another. */
const COMMON_TEAM_WORDS = new Set('the our team club gaa hurling na saint opposition opponents minors under senior seniors intermediate junior rovers gaels'.split(' '))

/** Finds which team was named: in full, by its short name, or by a word only that team has ("Ballyhale" for Ballyhale Shamrocks). */
function namedTeam(s: string, match: Match): TeamId | null {
  const full = (t: TeamId) => [match.teams[t].name, match.teams[t].short].map(n => normalise(n).trim()).filter(Boolean)
  let hit: TeamId | null = null
  for (const t of ['A', 'B'] as TeamId[]) if (full(t).some(n => s.includes(' ' + n + ' '))) hit = t
  if (hit) return hit
  if (match.track !== 'both' && / (opposition|opponents|opponent) /.test(s)) return match.track === 'A' ? 'B' : 'A'
  const names = surnames(match)
  const words = (t: TeamId) => normalise(match.teams[t].name).trim().split(' ').filter(w => w.length >= 4 && !COMMON_TEAM_WORDS.has(w) && !CALL_WORDS.has(w) && !names.has(w))
  const wa = words('A'), wb = words('B')
  const heard = s.trim().split(' ')
  for (const [t, mine, theirs] of [['A', wa, wb], ['B', wb, wa]] as [TeamId, string[], string[]][])
    if (mine.some(w => !theirs.includes(w) && heard.includes(w))) return t
  return null
}

export function tracked(match: Match, t: TeamId) {
  return match.track === 'both' || match.track === t
}

type Found =
  | { kind: 'none' }
  /** One player fits best. `others` means a different player was named just as clearly. */
  | { kind: 'one'; t: TeamId; num: number; d: number; others: boolean }
  /** Teammates (or players on both teams) who share the name that was heard. */
  | { kind: 'shared'; players: { t: TeamId; num: number; name: string }[] }

/** Finds the player a call names, allowing for mishearings. */
function findPlayer(tokens: string[], match: Match, teams: TeamId[]): Found {
  // Single words, and pairs joined up, since the mic often splits a name ("gill on").
  // Call words ("point", "over the bar") are never read as part of a name.
  const sheet = surnames(match)
  const nameish = (w: string) => (sheet.has(w) || !CALL_WORDS.has(w)) && !/\d/.test(w)
  const grams: { g: string; at: number }[] = []
  tokens.forEach((w, i) => {
    if (!nameish(w)) return
    grams.push({ g: w, at: i })
    if (i + 1 < tokens.length && nameish(tokens[i + 1])) grams.push({ g: w + tokens[i + 1], at: i })
  })
  // Each player's best match, and where in the call it was heard.
  const best = new Map<string, { t: TeamId; num: number; d: number; at: number; g: string }>()
  for (const n of nameForms(match, teams)) {
    for (const { g, at } of grams) {
      if (g.length < 3) continue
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
      const k = n.t + n.num, b = best.get(k)
      if (!b || score < b.d) best.set(k, { t: n.t, num: n.num, d: score, at, g })
    }
  }
  if (!best.size) return { kind: 'none' }
  const min = Math.min(...[...best.values()].map(b => b.d))
  const top = [...best.values()].filter(b => b.d === min).sort((a, b) => a.at - b.at)
  const same = top.filter(b => b.at === top[0].at)
  const others = top.length > same.length
  if (same.length === 1) return { kind: 'one', t: top[0].t, num: top[0].num, d: min, others }

  // Several players share the name: a first name, an initial or a number in the call settles it.
  const person = (b: { t: TeamId; num: number }) => match.teams[b.t].players.find(p => p.num === b.num)!
  const says = (b: { t: TeamId; num: number }) => {
    const first = nameParts(person(b).name).first
    return !!first && spokenForms(first).some(f => tokens.includes(f) || (first.length === 1 && tokens.includes(first)))
  }
  const byFirst = same.filter(says)
  const byNumber = same.filter(b => tokens.includes(String(b.num)))
  const pick = byFirst.length === 1 ? byFirst[0] : byNumber.length === 1 ? byNumber[0] : null
  if (pick) return { kind: 'one', t: pick.t, num: pick.num, d: min, others }
  return { kind: 'shared', players: same.map(b => ({ t: b.t, num: b.num, name: person(b).name })) }
}

/** Turns one spoken call into an event's who and what. */
export function parseCall(text: string, match: Match, taught: Taught[] = []): Parsed {
  const s = translate(normalise(text), match, taught)
  const flags: string[] = []
  let { action, detail } = parseAction(s)

  // Which team was named?
  let team = namedTeam(s, match)

  // A name from a tracked team's sheet?
  let num: number | null = null
  const tokens = s.trim().split(' ')
  const teams = (['A', 'B'] as TeamId[]).filter(t => tracked(match, t) && (!team || team === t))
  const found = findPlayer(tokens, match, teams)
  if (found.kind === 'one') {
    team = found.t
    num = found.num
    if (found.d >= 1) flags.push('Name heard slightly differently. Check the player.')
    if (found.others) flags.push('Two players named in one call. Check which one it was.')
  } else if (found.kind === 'shared') {
    if (found.players.every(p => p.t === found.players[0].t)) team = found.players[0].t
    flags.push(`Which one? ${found.players.map(p => `${p.name} (${p.num})`).join(' or ')}. Say the first name or number to tell them apart.`)
  } else if (!team && match.track !== 'both') {
    // A name from the other team's (optional) sheet still tells us whose event it is.
    const other: TeamId = match.track === 'A' ? 'B' : 'A'
    const o = findPlayer(tokens, match, [other])
    if (o.kind === 'shared' || (o.kind === 'one' && o.d === 0)) team = other
  }

  // A jersey number? Ignore the 65 when it is the shot source.
  if (num === null && found.kind !== 'shared') {
    // Distances are not jersey numbers: "free from the 21", "point from 40 metres".
    const spoken = s.replace(/ (the|from the) (13|14|20|21|45|65)(?= )/g, ' ').replace(/ \d{1,2} (m|metres?|meters?|yards?|yard) /g, ' ')
    const nums = spoken.trim().split(' ').filter(x => /^\d{1,2}$/.test(x)).map(Number).filter(n => !(n === 65 && detail === '65') && n >= 1 && n <= 40)
    if (nums.length) {
      num = nums[0]
      if (!team) {
        if (match.track !== 'both') team = match.track
        else flags.push('Number heard but no team. Check the team.')
      }
    }
  }

  if (num !== null && team && tracked(match, team) && !match.teams[team].players.some(p => p.num === num)) {
    flags.push(`Number ${num} isn't on the team sheet. Check the number.`)
  }

  if (!team && match.track !== 'both' && num === null && action && found.kind !== 'shared') {
    flags.push('No player or team heard.')
  }

  // A team tracked at team level keeps only the limited set, with no player.
  if (team && !tracked(match, team)) {
    num = null
    if (action && !LIMITED.includes(action)) flags.push(`${action} isn't kept for ${match.teams[team].name}. Change the team or delete it.`)
  } else if (team && num === null && action && found.kind !== 'shared') {
    flags.push('No player named.')
  }

  if (!action) flags.push('Could not work out the action.')
  // A keeper's save, not a shot of theirs that was saved.
  if (action === 'Saved' && (num === 1 || (num === 16 && / saves? /.test(s)))) action = 'Save'
  if (action && !SHOTS.includes(action) && action !== 'Puckout') detail = ''
  return { team, num, action, detail, flags }
}

/** The players a call could mean when teammates share the name that was heard. */
export function namesakes(text: string, match: Match, taught: Taught[] = []): { t: TeamId; num: number; name: string }[] {
  const s = translate(normalise(text), match, taught)
  const team = namedTeam(s, match)
  const teams = (['A', 'B'] as TeamId[]).filter(t => tracked(match, t) && (!team || team === t))
  const f = findPlayer(s.trim().split(' '), match, teams)
  return f.kind === 'shared' ? f.players : []
}

/** True when a call has nothing in it to log: no action, player or team. Usually just talk near the mic. */
export function isChatter(p: Parsed): boolean {
  return !p.action && p.num === null && !p.team && !p.flags.some(f => f.startsWith('Which one?'))
}

const UNDO = /^ (undo|undo that|scratch that|scrap that|cancel that|delete that) $/
/** "Scratch that" and the like, said on their own. */
export const isUndo = (text: string) => UNDO.test(normalise(text))

const clean = (p: Parsed) => !!p.action && (p.num !== null || !!p.team) && p.flags.every(f => f.startsWith('Name heard'))
const alike = (a: Parsed, b: Parsed) => a.action === b.action && a.detail === b.detail && a.num === b.num && a.team === b.team

/**
 * Splits "Gillane point Quaid puckout lost" into its two calls. With the mic on all
 * half, the browser often returns two quick calls as one. It only splits where both
 * sides are a full call (who and what); anything less is left whole.
 */
export function splitCalls(text: string, match: Match, taught: Taught[] = []): string[] {
  const words = text.trim().split(/\s+/)
  const acts = (part: string) => !!parseAction(translate(normalise(part), match, taught)).action
  for (let i = words.length - 1; i > 0; i--) {
    const at = (n: number) => [words.slice(0, n).join(' '), words.slice(n).join(' ')]
    const [left, right] = at(i)
    // Cheap check first: long stretches of talk have no action to split on.
    if (!acts(right) || !acts(left)) continue
    const l = parseCall(left, match, taught), r = parseCall(right, match, taught)
    if (!clean(l) || !clean(r)) continue
    // Give the second call its first name or "number" back, as long as the first call still reads the same.
    let cut = i
    while (cut > 1) {
      const w = normalise(words[cut - 1]).trim()
      if (w !== 'number' && (CALL_WORDS.has(w) || /\d/.test(w))) break
      if (!alike(parseCall(at(cut - 1)[0], match, taught), l) || !clean(parseCall(at(cut - 1)[1], match, taught))) break
      cut--
    }
    const [first, second] = at(cut)
    return [...splitCalls(first, match, taught), second]
  }
  return [text.trim()]
}

/** Of the browser's guesses for one call, picks the one that reads best as a call (or as several). */
export function bestGuess(guesses: string[], match: Match, taught: Taught[] = []): { text: string; parsed: Parsed; calls: string[] } {
  let best: { text: string; parsed: Parsed; calls: string[]; score: number } | null = null
  guesses.forEach((text, i) => {
    const calls = splitCalls(text, match, taught)
    const all = calls.map(c => parseCall(c, match, taught))
    // Prefer an action and a player; few flags; ties go to the browser's own order.
    const each = all.map(p => (p.action ? 4 : 0) + (p.num !== null ? 3 : 0) + (p.team ? 1 : 0) - p.flags.length)
    const score = each.reduce((a, b) => a + b, 0) / each.length + (calls.length - 1) - i * 0.1
    if (!best || score > best.score) best = { text, parsed: all[0], calls, score }
  })
  const b = best as unknown as { text: string; parsed: Parsed; calls: string[] } | null
  return b ?? { text: '', parsed: parseCall('', match, taught), calls: [] }
}
