import type { Half, Match, MatchEvent, TeamId } from './types'
import { PITCH_L, PITCH_W, SHOTS } from './types'
import { tracked } from './parse'

export const isScore = (e: MatchEvent) => e.action === 'Point' || e.action === 'Goal'
export const isShot = (e: MatchEvent) => !!e.action && SHOTS.includes(e.action)

/** Is this team attacking the right-hand goal in this half? */
export function attacksRight(match: Match, team: TeamId, half: Half): boolean {
  const aRight = half === 1 ? match.aRightFirst : !match.aRightFirst
  return team === 'A' ? aRight : !aRight
}

/** Metres from the goal the team is shooting at. */
export function shotDistance(match: Match, e: MatchEvent): number | null {
  if (e.x === null || e.y === null || !e.team) return null
  const gx = attacksRight(match, e.team, e.half) ? PITCH_L : 0
  return Math.hypot(gx - e.x, e.y - PITCH_W / 2)
}

/** Metres from the team's own end line, for puckouts. */
export function puckoutDepth(match: Match, e: MatchEvent): number | null {
  if (e.x === null || !e.team) return null
  return attacksRight(match, e.team, e.half) ? e.x : PITCH_L - e.x
}

export const ZONES = ['Inside 20m', '20m to 45m', '45m to 65m', 'Beyond 65m']
export const zoneOf = (d: number) => (d < 20 ? 0 : d < 45 ? 1 : d < 65 ? 2 : 3)
export const LENGTHS = ['Short (inside own 45)', 'Medium (to halfway)', 'Long (past halfway)']
export const lengthOf = (d: number) => (d < 45 ? 0 : d < PITCH_L / 2 ? 1 : 2)

export function scoreline(events: MatchEvent[], team: TeamId): { goals: number; points: number; text: string } {
  let goals = 0, points = 0
  for (const e of events) {
    if (e.team !== team) continue
    if (e.action === 'Goal') goals++
    if (e.action === 'Point') points++
  }
  return { goals, points, text: `${goals}-${String(points).padStart(2, '0')}` }
}

/** Cards as "1Y 1B 1R", or empty. */
export function cardsText(events: MatchEvent[]): string {
  return ([['Yellow card', 'Y'], ['Black card', 'B'], ['Red card', 'R']] as const)
    .map(([a, l]) => [events.filter(e => e.action === a).length, l] as const).filter(([n]) => n).map(([n, l]) => n + l).join(' ')
}

export interface TeamStats {
  saves: number
  cards: string
  tracked: boolean
  score: string
  total: number
  shots: number
  scores: number
  fromPlay: number
  fromDead: number
  success: number | null
  wides: number
  puckouts: number
  puckoutsWon: number
  turnoversWon: number
  turnoversLost: number
  hooks: number
  blocks: number
  tackles: number
  freesWon: number
  freesConceded: number
  zones: { shots: number; scores: number }[]
  lengths: { total: number; won: number }[]
}

export function teamStats(match: Match, events: MatchEvent[], team: TeamId): TeamStats {
  const mine = events.filter(e => e.team === team)
  const c = (a: string) => mine.filter(e => e.action === a).length
  const shots = mine.filter(isShot)
  const scores = shots.filter(isScore)
  const pk = mine.filter(e => e.action === 'Puckout')
  const sc = scoreline(events, team)
  const zones = [0, 1, 2, 3].map(() => ({ shots: 0, scores: 0 }))
  for (const e of shots) {
    const d = shotDistance(match, e)
    if (d === null) continue
    const z = zones[zoneOf(d)]
    z.shots++
    if (isScore(e)) z.scores++
  }
  const lengths = [0, 1, 2].map(() => ({ total: 0, won: 0 }))
  for (const e of pk) {
    const d = puckoutDepth(match, e)
    if (d === null) continue
    const l = lengths[lengthOf(d)]
    l.total++
    if (e.detail === 'Won') l.won++
  }
  return {
    saves: c('Save'),
    cards: cardsText(mine),
    tracked: tracked(match, team),
    score: sc.text,
    total: sc.goals * 3 + sc.points,
    shots: shots.length,
    scores: scores.length,
    fromPlay: scores.filter(e => e.detail === 'Play' || !e.detail).length,
    fromDead: scores.filter(e => e.detail && e.detail !== 'Play').length,
    success: shots.length ? Math.round((scores.length / shots.length) * 100) : null,
    wides: c('Wide'),
    puckouts: pk.length,
    puckoutsWon: pk.filter(e => e.detail === 'Won').length,
    turnoversWon: c('Turnover won'),
    turnoversLost: c('Turnover lost'),
    hooks: c('Hook'),
    blocks: c('Block'),
    tackles: c('Tackle'),
    freesWon: c('Free won'),
    freesConceded: c('Free conceded'),
    zones,
    lengths,
  }
}

export interface PlayerRow {
  team: TeamId
  num: number
  name: string
  score: string
  shots: number
  success: string
  wides: number
  turnoversWon: number
  turnoversLost: number
  hooks: number
  blocks: number
  tackles: number
  freesWon: number
  freesConceded: number
  saves: number
  cards: string
  rank: number
}

export function playerRows(match: Match, events: MatchEvent[]): PlayerRow[] {
  const rows: PlayerRow[] = []
  for (const team of ['A', 'B'] as TeamId[]) {
    if (!tracked(match, team)) continue
    const nums = new Set(events.filter(e => e.team === team && e.num !== null).map(e => e.num as number))
    for (const num of [...nums].sort((a, b) => a - b)) {
      const mine = events.filter(e => e.team === team && e.num === num)
      const c = (a: string) => mine.filter(e => e.action === a).length
      const shots = mine.filter(isShot)
      const scores = shots.filter(isScore)
      const dead = mine.filter(e => e.action === 'Point' && e.detail && e.detail !== 'Play').length
      const p = match.teams[team].players.find(x => x.num === num)
      rows.push({
        team, num, name: p?.name || `${match.teams[team].short} ${num}`,
        score: `${c('Goal')}-${c('Point')}${dead ? ` (${dead}f)` : ''}`,
        shots: shots.length,
        success: shots.length ? `${Math.round((scores.length / shots.length) * 100)}%` : '–',
        wides: c('Wide'), turnoversWon: c('Turnover won'), turnoversLost: c('Turnover lost'),
        hooks: c('Hook'), blocks: c('Block'), tackles: c('Tackle'), freesWon: c('Free won'), freesConceded: c('Free conceded'),
        saves: c('Save'), cards: cardsText(mine),
        rank: c('Goal') * 3 + c('Point') + mine.length / 100,
      })
    }
  }
  return rows.sort((a, b) => b.rank - a.rank)
}

export function fmtTime(s: number): string {
  const t = Math.max(0, Math.floor(s))
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = t % 60
  const mm = h ? String(m).padStart(2, '0') : String(m)
  return (h ? h + ':' : '') + mm + ':' + String(x).padStart(2, '0')
}

function csvCell(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v)
  // Neutralise spreadsheet formulas and quote anything awkward.
  const safe = /^[=+\-@]/.test(s) ? "'" + s : s
  return /[",\n]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe
}

/** Match clock for a video time: time since that half's throw-in, or the video time if no throw-in is marked. */
export function matchTime(match: Match, half: Half, t: number): string {
  const start = match.throwIn?.[half]
  if (start === undefined) return fmtTime(t)
  const d = t - start
  return d < 0 ? '-' + fmtTime(-d) : fmtTime(d)
}

export function toCsv(match: Match): string {
  const head = ['half', 'match_time', 'video_time', 'team', 'number', 'player', 'action', 'detail', 'x_m', 'y_m', 'metres_to_goal', 'said', 'how', 'to_check']
  const lines = [head.join(',')]
  const sorted = [...match.events].sort((a, b) => a.half - b.half || a.t - b.t)
  for (const e of sorted) {
    const team = e.team ? match.teams[e.team] : null
    const p = team && e.num !== null ? team.players.find(x => x.num === e.num) : null
    const d = isShot(e) ? shotDistance(match, e) : null
    lines.push([
      e.half, match.throwIn?.[e.half] === undefined ? '' : matchTime(match, e.half, e.t), fmtTime(e.t), team?.name ?? '', e.num ?? '', p?.name ?? '', e.action ?? '', e.detail,
      e.x === null ? '' : e.x.toFixed(1), e.y === null ? '' : e.y.toFixed(1), d === null ? '' : d.toFixed(0),
      e.said, e.origin, e.flags.join(' | '),
    ].map(csvCell).join(','))
  }
  return lines.join('\n')
}
