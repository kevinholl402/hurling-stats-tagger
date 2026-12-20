import type { Dot } from '../components/Pitch'
import type { Half, Match, MatchEvent, TeamId } from './types'
import { attacksRight, isScore, isShot } from './stats'

export function teamColor(match: Match, t: TeamId | null): string {
  return t ? match.teams[t].color : '#8a8f8c'
}

export function playerName(match: Match, t: TeamId | null, num: number | null): string {
  if (!t) return 'No team set'
  const team = match.teams[t]
  if (num === null) return team.name + ' (team)'
  const p = team.players.find(x => x.num === num)
  return p?.name ? `${p.name} (${num})` : `${team.short} ${num}`
}

export function describe(match: Match, e: MatchEvent): string {
  const who = playerName(match, e.team, e.num)
  const what = e.action ?? 'No action yet'
  return `${who} · ${what}${e.detail ? ` (${e.detail})` : ''}`
}

export function attackLabels(match: Match, half: Half): { left: string; right: string } {
  const aRight = attacksRight(match, 'A', half)
  const right = aRight ? match.teams.A.name : match.teams.B.name
  const left = aRight ? match.teams.B.name : match.teams.A.name
  return { left: `◂ ${left} attack`, right: `${right} attack ▸` }
}

export function eventDot(match: Match, e: MatchEvent, opts: { selected?: boolean; dim?: boolean; shapes?: boolean } = {}): Dot | null {
  if (e.x === null || e.y === null) return null
  let shape: Dot['shape'] = 'dot'
  if (opts.shapes) {
    if (isShot(e) && !isScore(e)) shape = e.action === 'Wide' ? 'ring' : 'square'
    if (e.action === 'Puckout' && e.detail === 'Lost') shape = 'ring'
  }
  return { id: e.id, x: e.x, y: e.y, color: teamColor(match, e.team), shape, selected: opts.selected, flagged: e.flags.length > 0, dim: opts.dim, label: describe(match, e) }
}

/** Shot positions are stored as tapped; when both halves are shown, flip 2nd-half events so every team always attacks the same way. */
export function normaliseForMap(_match: Match, e: MatchEvent): MatchEvent {
  if (e.half === 1 || e.x === null || e.y === null) return e
  return { ...e, x: 145 - e.x, y: 90 - e.y }
}

export function download(name: string, text: string, type: string) {
  const blob = new Blob([text], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function safeFileName(s: string): string {
  return s.replace(/[^a-z0-9-_ ]/gi, '').trim().replace(/\s+/g, '-') || 'match'
}
