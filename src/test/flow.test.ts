import { describe, expect, it } from 'vitest'
import { matchFlow } from '../lib/flow'
import { newMatch } from '../lib/storage'
import { teamStats, playerRows } from '../lib/stats'
import type { MatchEvent } from '../lib/types'

const ev = (min: number, team: 'A' | 'B', action: MatchEvent['action'], half: 1 | 2 = 1): MatchEvent =>
  ({ id: `${half}${min}${team}`, half, t: (half === 1 ? 100 : 5000) + min * 60, team, num: 1, action, detail: 'Play', x: null, y: null, said: '', origin: 'voice', flags: [] })

describe('matchFlow', () => {
  const m = { ...newMatch(), throwIn: { 1: 100, 2: 5000 } }
  // Out of order on purpose: late additions in Review go to the end of the list.
  m.events = [ev(5, 'A', 'Point', 2), ev(2, 'A', 'Point'), ev(4, 'B', 'Goal'), ev(12, 'A', 'Point'), ev(33, 'A', 'Goal'), ev(6, 'A', 'Wide')]
  const f = matchFlow(m)
  it('runs the score in match order across both halves', () => {
    expect(f.scores.map(s => [s.a, s.b])).toEqual([[1, 0], [1, 3], [2, 3], [5, 3], [6, 3]])
    expect(f.halfAt).toBe(35)
    expect(f.scores[4].min).toBe(40)
  })
  it('finds the lead, the best run and lead changes', () => {
    expect(f.biggestLead).toEqual({ team: 'A', by: 3 })
    expect(f.bestRun).toEqual({ team: 'A', points: 5, scores: 3 })
    expect(f.leadChanges).toBe(2)
  })
  it('adds up each ten minutes to the full score', () => {
    expect(f.spells.reduce((n, s) => n + s.a, 0)).toBe(6)
    expect(f.spells.reduce((n, s) => n + s.b, 0)).toBe(3)
  })
  it('copes with no scores', () => {
    expect(matchFlow(newMatch())).toMatchObject({ scores: [], biggestLead: null, bestRun: null })
  })
})

describe('saves and cards', () => {
  it('are counted for the team and the player', () => {
    const m = newMatch()
    m.events = [ev(1, 'A', 'Save'), ev(2, 'A', 'Yellow card'), ev(3, 'A', 'Red card')]
    expect(teamStats(m, m.events, 'A')).toMatchObject({ saves: 1, cards: '1Y 1R' })
    expect(playerRows(m, m.events)[0]).toMatchObject({ saves: 1, cards: '1Y 1R' })
  })
})

describe('newMatch', () => {
  it('carries your team over but not the opposition or events', () => {
    const last = newMatch()
    last.teams.A = { ...last.teams.A, name: 'Limerick', players: [{ num: 14, name: 'Aaron Gillane' }] }
    last.teams.B.name = 'Galway'
    last.events = [ev(1, 'A', 'Point')]
    const m = newMatch(last)
    expect(m.teams.A.name).toBe('Limerick')
    expect(m.teams.B.name).toBe('Opposition')
    expect(m.events).toEqual([])
    m.teams.A.players[0].name = 'x'
    expect(last.teams.A.players[0].name).toBe('Aaron Gillane')
  })
})
