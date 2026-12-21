import { describe, expect, it } from 'vitest'
import { matchLine, seasonPlayers, seasonShots, seasonTotals } from '../lib/season'
import { newMatch } from '../lib/storage'
import type { Match, MatchEvent } from '../lib/types'

let n = 0
const ev = (p: Partial<MatchEvent>): MatchEvent => ({ id: 'e' + n++, half: 1, t: 0, team: 'A', num: null, action: 'Point', detail: 'Play', x: 130, y: 45, said: '', origin: 'button', flags: [], ...p })

function game(opp: string, gillaneNum: number, events: MatchEvent[]): Match {
  const m = newMatch()
  m.teams.A = { ...m.teams.A, name: 'Limerick', players: m.teams.A.players.map(p => ({ ...p, name: p.num === gillaneNum ? 'Aaron Gillane' : '' })) }
  m.teams.B = { ...m.teams.B, name: opp }
  m.events = events
  return m
}

describe('season', () => {
  const g1 = game('Galway', 14, [ev({ num: 14, action: 'Goal' }), ev({ num: 14 }), ev({ team: 'B', action: 'Point' }), ev({ num: 14, action: 'Wide' })])
  const g2 = game('Cork', 15, [ev({ num: 15, detail: 'Free' }), ev({ team: 'B', action: 'Goal' }), ev({ team: 'B', action: 'Goal' }), ev({ num: 9 })])
  it('adds up results', () => {
    expect(matchLine(g1)).toMatchObject({ us: '1-01', them: '0-01', result: 'W' })
    expect(matchLine(g2)).toMatchObject({ us: '0-02', them: '2-00', result: 'L' })
    expect(seasonTotals([g1, g2])).toMatchObject({ played: 2, won: 1, lost: 1, shots: 5, scores: 4 })
  })
  it('follows a player by name when the number changes', () => {
    const ps = seasonPlayers([g1, g2])
    expect(ps[0]).toMatchObject({ name: 'Aaron Gillane', games: 2, goals: 1, points: 2, deadPoints: 1, wides: 1 })
    expect(ps.find(p => p.name === 'Number 9')?.games).toBe(1)
  })
  it('turns shots so we always attack right', () => {
    const g = game('Clare', 14, [ev({ half: 2, x: 10, y: 40 })])
    expect(seasonShots([g])[0]).toMatchObject({ x: 135, y: 50 })
  })
})
