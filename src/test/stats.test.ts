import { describe, expect, it } from 'vitest'
import { newMatch } from '../lib/storage'
import { playerRows, shotDistance, teamStats, toCsv, puckoutDepth, lengthOf } from '../lib/stats'
import { parseSheet } from '../screens/Setup'
import type { MatchEvent } from '../lib/types'

const ev = (p: Partial<MatchEvent>): MatchEvent => ({ id: Math.random().toString(), half: 1, t: 0, team: 'A', num: 14, action: 'Point', detail: 'Play', x: 130, y: 45, said: '', origin: 'voice', flags: [], ...p })

describe('stats', () => {
  const m = newMatch()
  m.events = [
    ev({}), ev({ action: 'Wide', x: 120 }), ev({ action: 'Goal', x: 140 }),
    ev({ team: 'B', num: null, action: 'Point', x: 20 }),
    ev({ num: 1, action: 'Puckout', detail: 'Won', x: 80 }), ev({ num: 1, action: 'Puckout', detail: 'Lost', x: 30 }),
    ev({ half: 2, action: 'Point', x: 15 }),
  ]
  it('measures shot distance to the goal being attacked, swapping at half time', () => {
    expect(shotDistance(m, m.events[0])).toBeCloseTo(15)
    expect(shotDistance(m, m.events[3])).toBeCloseTo(20)
    expect(shotDistance(m, m.events[6])).toBeCloseTo(15)
  })
  it('counts scores, shots and success', () => {
    const s = teamStats(m, m.events, 'A')
    expect(s.score).toBe('1-02')
    expect(s.total).toBe(5)
    expect(s.shots).toBe(4)
    expect(s.success).toBe(75)
    expect(s.puckoutsWon).toBe(1)
    expect(s.puckouts).toBe(2)
  })
  it('sorts puckouts into lengths from the team\'s own end', () => {
    expect(lengthOf(puckoutDepth(m, m.events[4])!)).toBe(2)
    expect(lengthOf(puckoutDepth(m, m.events[5])!)).toBe(0)
  })
  it('lists only tracked teams in the player table', () => {
    expect(playerRows(m, m.events).every(r => r.team === 'A')).toBe(true)
  })
  it('neutralises spreadsheet formulas in the CSV', () => {
    const m2 = newMatch()
    m2.events = [ev({ said: '=HYPERLINK("x")' })]
    expect(toCsv(m2)).toContain(`"'=HYPERLINK(""x"")"`)
  })
  it('reads a pasted team sheet', () => {
    expect(parseSheet('1 Darach Fahy\n14. Aaron Gillane\nrubbish')).toEqual([{ num: 1, name: 'Darach Fahy' }, { num: 14, name: 'Aaron Gillane' }])
  })
})

describe('matchTime', () => {
  it('counts from the throw-in of each half', async () => {
    const { matchTime } = await import('../lib/stats')
    const { newMatch } = await import('../lib/storage')
    const m = { ...newMatch(), throwIn: { 1: 192, 2: 2700 } }
    expect(matchTime(m, 1, 192)).toBe('0:00')
    expect(matchTime(m, 1, 192 + 754)).toBe('12:34')
    expect(matchTime(m, 1, 180)).toBe('-0:12')
    expect(matchTime(m, 2, 2760)).toBe('1:00')
    expect(matchTime(newMatch(), 1, 75)).toBe('1:15')
  })
})
