import type { Match, Team } from './types'

const KEY = 'hurling-stats-tagger.matches.v1'

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
}

function blankTeam(name: string, short: string, color: string): Team {
  return { name, short, color, players: Array.from({ length: 15 }, (_, i) => ({ num: i + 1, name: '' })) }
}

export function newMatch(): Match {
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

export function saveMatches(list: Match[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    // Storage full or blocked: the export button still works.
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
