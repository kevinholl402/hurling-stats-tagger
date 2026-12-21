import type { Match, Team } from './types'

export const KEY = 'hurling-stats-tagger.matches.v1'
const CURRENT_KEY = 'hurling-stats-tagger.current'

/** The match that was open last. */
export const loadCurrent = (): string => { try { return localStorage.getItem(CURRENT_KEY) ?? '' } catch { return '' } }
export const saveCurrent = (id: string): void => { try { localStorage.setItem(CURRENT_KEY, id) } catch { /* ignore */ } }

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
}

function blankTeam(name: string, short: string, color: string): Team {
  return { name, short, color, players: Array.from({ length: 15 }, (_, i) => ({ num: i + 1, name: '' })) }
}

/** A blank match. Given the last match, it keeps your team: name, colour and players. */
export function newMatch(last?: Match): Match {
  const m = blankMatch()
  if (!last) return m
  const ours = last.track === 'B' ? 'B' : 'A'
  const players = last.teams[ours].players
  if (!players.some(p => p.name.trim())) return m
  m.teams[ours] = { ...last.teams[ours], players: players.map(p => ({ ...p })) }
  if (ours === 'B') m.teams.A = blankTeam('Opposition', 'OPP', '#3fae6a')
  m.track = last.track
  return m
}

function blankMatch(): Match {
  return {
    id: uid(),
    name: 'New match',
    date: new Date().toISOString().slice(0, 10),
    teams: { A: blankTeam('Our team', 'US', '#c0476e'), B: blankTeam('Opposition', 'OPP', '#3fae6a') },
    track: 'A',
    aRightFirst: true,
    videoName: '',
    events: [],
  }
}

export function loadMatches(): Match[] {
  try {
    const raw = localStorage.getItem(KEY)
    const list = raw ? (JSON.parse(raw) as Match[]) : []
    return Array.isArray(list) ? list.filter(m => m && m.id && m.teams && Array.isArray(m.events)) : []
  } catch {
    return []
  }
}

/** Returns false when the browser would not store them (full or blocked). */
export function saveMatches(list: Match[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
    return true
  } catch {
    return false
  }
}

/** Reads a match exported as JSON, checking the shape before trusting it. */
export function importMatch(text: string): Match {
  const m = JSON.parse(text) as Match
  if (!m || typeof m !== 'object' || !m.teams?.A || !m.teams?.B || !Array.isArray(m.events)) {
    throw new Error('That file is not a match export from this app.')
  }
  return { ...m, id: uid() }
}

const TAUGHT_KEY = 'hurling-stats-tagger.taught.v1'

/** Words the user taught the app (kept across all matches on this computer). */
export function loadTaught(): { heard: string; meant: string }[] {
  try {
    const list = JSON.parse(localStorage.getItem(TAUGHT_KEY) ?? '[]')
    return Array.isArray(list) ? list.filter(t => t && typeof t.heard === 'string' && typeof t.meant === 'string') : []
  } catch {
    return []
  }
}

export function saveTaught(list: { heard: string; meant: string }[]): void {
  try { localStorage.setItem(TAUGHT_KEY, JSON.stringify(list)) } catch { /* ignore */ }
}
