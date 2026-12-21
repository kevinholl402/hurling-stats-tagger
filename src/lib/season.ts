// Totals across several matches, for the team you track.
// Players are matched by name between matches (numbers change from game to game),
// and by number only when no name was entered.
import type { Match, MatchEvent, TeamId } from './types'
import { PITCH_L, PITCH_W } from './types'
import { attacksRight, isScore, isShot, puckoutDepth, lengthOf, scoreline, shotDistance, zoneOf } from './stats'
import { fold } from './irish'

/** The team followed across the season in this match: the one tracked in full (team A when both are). */
export const ourTeam = (m: Match): TeamId => (m.track === 'B' ? 'B' : 'A')
export const theirTeam = (m: Match): TeamId => (ourTeam(m) === 'A' ? 'B' : 'A')

export interface MatchLine {
  id: string
  date: string
  opponent: string
  us: string
  them: string
  usTotal: number
  themTotal: number
  result: 'W' | 'D' | 'L'
  shots: number
  scores: number
  wides: number
  puckouts: number
  puckoutsWon: number
  turnoversWon: number
  turnoversLost: number
  unchecked: number
}

export function matchLine(m: Match): MatchLine {
  const us = ourTeam(m), them = theirTeam(m)
  const mine = m.events.filter(e => e.team === us)
  const a = scoreline(m.events, us), b = scoreline(m.events, them)
  const usTotal = a.goals * 3 + a.points, themTotal = b.goals * 3 + b.points
  const shots = mine.filter(isShot)
  const pk = mine.filter(e => e.action === 'Puckout')
  return {
    id: m.id, date: m.date, opponent: m.teams[them].name, us: a.text, them: b.text, usTotal, themTotal,
    result: usTotal > themTotal ? 'W' : usTotal < themTotal ? 'L' : 'D',
    shots: shots.length, scores: shots.filter(isScore).length, wides: mine.filter(e => e.action === 'Wide').length,
    puckouts: pk.length, puckoutsWon: pk.filter(e => e.detail === 'Won').length,
    turnoversWon: mine.filter(e => e.action === 'Turnover won').length,
    turnoversLost: mine.filter(e => e.action === 'Turnover lost').length,
    unchecked: m.events.filter(e => e.flags.length).length,
  }
}

export interface SeasonPlayer {
  key: string
  name: string
  games: number
  goals: number
  points: number
  deadPoints: number
  shots: number
  scores: number
  wides: number
  turnoversWon: number
  turnoversLost: number
  hooks: number
  blocks: number
  tackles: number
  freesWon: number
  freesConceded: number
}

export function seasonPlayers(matches: Match[]): SeasonPlayer[] {
  const rows = new Map<string, SeasonPlayer>()
  for (const m of matches) {
    const us = ourTeam(m)
    const seen = new Set<string>()
    for (const e of m.events) {
      if (e.team !== us || e.num === null) continue
      const p = m.teams[us].players.find(x => x.num === e.num)
      const name = p?.name.trim() || `Number ${e.num}`
      const key = p?.name.trim() ? fold(p.name) : `#${e.num}`
      let r = rows.get(key)
      if (!r) {
        r = { key, name, games: 0, goals: 0, points: 0, deadPoints: 0, shots: 0, scores: 0, wides: 0, turnoversWon: 0, turnoversLost: 0, hooks: 0, blocks: 0, tackles: 0, freesWon: 0, freesConceded: 0 }
        rows.set(key, r)
      }
      if (!seen.has(key)) { seen.add(key); r.games++ }
      add(r, e)
    }
  }
  return [...rows.values()].sort((a, b) => b.goals * 3 + b.points - (a.goals * 3 + a.points) || b.games - a.games || a.name.localeCompare(b.name))
}

function add(r: SeasonPlayer, e: MatchEvent) {
  if (isShot(e)) { r.shots++; if (isScore(e)) r.scores++ }
  switch (e.action) {
    case 'Goal': r.goals++; break
    case 'Point': r.points++; if (e.detail && e.detail !== 'Play') r.deadPoints++; break
    case 'Wide': r.wides++; break
    case 'Turnover won': r.turnoversWon++; break
    case 'Turnover lost': r.turnoversLost++; break
    case 'Hook': r.hooks++; break
    case 'Block': r.blocks++; break
    case 'Tackle': r.tackles++; break
    case 'Free won': r.freesWon++; break
    case 'Free conceded': r.freesConceded++; break
  }
}

export interface SeasonTotals {
  played: number
  won: number
  drawn: number
  lost: number
  scoredAvg: number
  concededAvg: number
  shots: number
  scores: number
  wides: number
  puckouts: number
  puckoutsWon: number
  turnoversWon: number
  turnoversLost: number
  zones: { shots: number; scores: number }[]
  lengths: { total: number; won: number }[]
}

export function seasonTotals(matches: Match[]): SeasonTotals {
  const lines = matches.map(matchLine)
  const n = lines.length || 1
  const zones = [0, 1, 2, 3].map(() => ({ shots: 0, scores: 0 }))
  const lengths = [0, 1, 2].map(() => ({ total: 0, won: 0 }))
  for (const m of matches) {
    const us = ourTeam(m)
    for (const e of m.events) {
      if (e.team !== us) continue
      if (isShot(e)) { const d = shotDistance(m, e); if (d !== null) { const z = zones[zoneOf(d)]; z.shots++; if (isScore(e)) z.scores++ } }
      if (e.action === 'Puckout') { const d = puckoutDepth(m, e); if (d !== null) { const l = lengths[lengthOf(d)]; l.total++; if (e.detail === 'Won') l.won++ } }
    }
  }
  const sum = (f: (l: MatchLine) => number) => lines.reduce((a, l) => a + f(l), 0)
  return {
    played: lines.length,
    won: lines.filter(l => l.result === 'W').length,
    drawn: lines.filter(l => l.result === 'D').length,
    lost: lines.filter(l => l.result === 'L').length,
    scoredAvg: sum(l => l.usTotal) / n,
    concededAvg: sum(l => l.themTotal) / n,
    shots: sum(l => l.shots), scores: sum(l => l.scores), wides: sum(l => l.wides),
    puckouts: sum(l => l.puckouts), puckoutsWon: sum(l => l.puckoutsWon),
    turnoversWon: sum(l => l.turnoversWon), turnoversLost: sum(l => l.turnoversLost),
    zones, lengths,
  }
}

/** Every shot by our team in these matches, turned so we always attack the right-hand goal. */
export function seasonShots(matches: Match[]): (MatchEvent & { x: number; y: number; match: Match })[] {
  const out: (MatchEvent & { x: number; y: number; match: Match })[] = []
  for (const m of matches) {
    const us = ourTeam(m)
    for (const e of m.events) {
      if (e.team !== us || !isShot(e) || e.x === null || e.y === null) continue
      const right = attacksRight(m, us, e.half)
      out.push({ ...e, match: m, x: right ? e.x : PITCH_L - e.x, y: right ? e.y : PITCH_W - e.y })
    }
  }
  return out
}

export function seasonCsv(players: SeasonPlayer[]): string {
  const head = ['player', 'games', 'goals', 'points', 'points_from_frees_65s_sidelines', 'total', 'per_game', 'shots', 'success_pct', 'wides', 'turnovers_won', 'turnovers_lost', 'hooks', 'blocks', 'tackles', 'frees_won', 'frees_conceded']
  const lines = [head.join(',')]
  for (const p of players) {
    const total = p.goals * 3 + p.points
    const cells = [p.name, p.games, p.goals, p.points, p.deadPoints, total, (total / p.games).toFixed(1), p.shots, p.shots ? Math.round((p.scores / p.shots) * 100) : '', p.wides, p.turnoversWon, p.turnoversLost, p.hooks, p.blocks, p.tackles, p.freesWon, p.freesConceded]
    lines.push(cells.map(c => { const s = String(c); const safe = /^[=+\-@]/.test(s) ? "'" + s : s; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe }).join(','))
  }
  return lines.join('\n')
}
