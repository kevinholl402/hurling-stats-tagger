import { describe, expect, it } from 'vitest'
import { parseCall, normalise } from '../lib/parse'
import { newMatch } from '../lib/storage'
import type { Match } from '../lib/types'

function match(track: Match['track'] = 'A'): Match {
  const m = newMatch()
  m.track = track
  m.teams.A = { ...m.teams.A, name: 'Limerick', short: 'LIM', players: m.teams.A.players.map(p => ({ ...p, name: ({ 1: 'Nickie Quaid', 5: 'Diarmaid Byrnes', 7: 'Gearóid Hegarty', 9: 'Cian Lynch', 14: 'Aaron Gillane' } as Record<number, string>)[p.num] ?? '' })) }
  m.teams.B = { ...m.teams.B, name: 'Galway', short: 'GAL', players: m.teams.B.players.map(p => ({ ...p, name: ({ 1: 'Darach Fahy', 13: 'Conor Whelan' } as Record<number, string>)[p.num] ?? '' })) }
  return m
}

describe('normalise', () => {
  it('turns number words into digits', () => {
    expect(normalise('Number Nine point')).toBe(' number 9 point ')
    expect(normalise('twenty one wide')).toBe(' 21 wide ')
    expect(normalise('point from the sixty five')).toBe(' point from the 65 ')
  })
})

describe('parseCall', () => {
  const m = match()
  it('reads a surname and an action', () => {
    expect(parseCall('Gillane point', m)).toMatchObject({ team: 'A', num: 14, action: 'Point', detail: 'Play', flags: [] })
  })
  it('reads a free as the source of a point', () => {
    expect(parseCall('Byrnes point free', m)).toMatchObject({ num: 5, action: 'Point', detail: 'Free' })
  })
  it('reads a 65 without taking 65 as the jersey number', () => {
    expect(parseCall('Byrnes point from the 65', m)).toMatchObject({ num: 5, action: 'Point', detail: '65' })
  })
  it('reads a jersey number for the tracked team', () => {
    expect(parseCall('number 9 turnover', m)).toMatchObject({ team: 'A', num: 9, action: 'Turnover won' })
  })
  it('tolerates a slightly misheard name and flags it', () => {
    const p = parseCall('Gilane wide', m)
    expect(p).toMatchObject({ num: 14, action: 'Wide' })
    expect(p.flags.length).toBe(1)
  })
  it('keeps the other team at team level', () => {
    expect(parseCall('Galway point', m)).toMatchObject({ team: 'B', num: null, action: 'Point', flags: [] })
  })
  it('reads puckouts won and lost', () => {
    expect(parseCall('Quaid puckout lost', m)).toMatchObject({ num: 1, action: 'Puckout', detail: 'Lost' })
    expect(parseCall('Galway puckout won', m)).toMatchObject({ team: 'B', action: 'Puckout', detail: 'Won' })
  })
  it('tells a turnover lost from a turnover won', () => {
    expect(parseCall('Lynch turnover lost', m).action).toBe('Turnover lost')
    expect(parseCall('Lynch turnover', m).action).toBe('Turnover won')
  })
  it('reads hooks, blocks and tackles', () => {
    expect(parseCall('Hegarty hook', m).action).toBe('Hook')
    expect(parseCall('Lynch block', m).action).toBe('Block')
    expect(parseCall('Byrnes tackle', m).action).toBe('Tackle')
  })
  it('reads a free won when no shot is mentioned', () => {
    expect(parseCall('Lynch fouled', m).action).toBe('Free won')
  })
  it('flags a call with no action', () => {
    expect(parseCall('Gillane', m).flags).toContain('Could not work out the action.')
  })
  it('uses names from both teams when both are tracked', () => {
    expect(parseCall('Whelan hook', match('both'))).toMatchObject({ team: 'B', num: 13, action: 'Hook' })
  })
  it('asks for the team when a number is heard and both teams are tracked', () => {
    expect(parseCall('number 9 point', match('both')).flags).toContain('Number heard but no team. Check the team.')
  })
  it('treats a keeper save as a save', () => {
    expect(parseCall('Quaid save', m).action).toBe('Save')
  })
})

describe('mishearings', () => {
  const m = match()
  it('joins a name the mic split in two', () => {
    expect(parseCall('gill on point', m)).toMatchObject({ num: 14, action: 'Point' })
    expect(parseCall('Hagerty hook', m)).toMatchObject({ num: 7, action: 'Hook' })
    expect(parseCall('burns tackle', m)).toMatchObject({ num: 5, action: 'Tackle' })
  })
  it('reads action words that sound alike', () => {
    expect(parseCall('Gillane pint', m).action).toBe('Point')
    expect(parseCall('Lynch hawk', m).action).toBe('Hook')
    expect(parseCall('Quaid pocket lost', m)).toMatchObject({ num: 1, action: 'Puckout', detail: 'Lost' })
    expect(parseCall('Quaid park out', m).action).toBe('Puckout')
    expect(parseCall('Lynch turn over', m).action).toBe('Turnover won')
    expect(parseCall('Galway white', m)).toMatchObject({ team: 'B', action: 'Wide' })
  })
  it('keeps a real surname that sounds like a call word', () => {
    const w = match()
    w.teams.A.players[10] = { num: 11, name: 'Kevin White' }
    expect(parseCall('White point', w)).toMatchObject({ num: 11, action: 'Point' })
  })
  it('uses words the user taught it', () => {
    const taught = [{ heard: 'kill hen', meant: 'Gillane' }, { heard: 'the bar', meant: 'point' }]
    expect(parseCall('kill hen over the bar', m, taught)).toMatchObject({ num: 14, action: 'Point' })
  })
})

describe('bestGuess', () => {
  it('picks the guess that makes sense as a call', async () => {
    const { bestGuess } = await import('../lib/parse')
    const r = bestGuess(['gill on paint', 'gillane point', 'kill hen point'], match())
    expect(r.text).toBe('gillane point')
    expect(r.parsed).toMatchObject({ num: 14, action: 'Point', flags: [] })
  })
})
