import { describe, expect, it } from 'vitest'
import { isChatter, isUndo, parseCall, normalise, splitCalls } from '../lib/parse'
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
    const p = parseCall('Gillanne wide', m)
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
    const r = bestGuess(['jill and pain', 'gillane point', 'kill hen point'], match())
    expect(r.text).toBe('gillane point')
    expect(r.parsed).toMatchObject({ num: 14, action: 'Point', flags: [] })
  })
})

describe('Irish names', () => {
  function irish(): Match {
    const m = match()
    const names: Record<number, string> = {
      2: 'Seán Finn', 3: 'Dan Morrissey', 4: 'Barry Nash', 6: 'Declan Hannon', 8: 'Will O\'Donoghue',
      10: 'Gearóid Hegarty', 11: 'Cian Lynch', 12: 'Tadhg de Búrca', 13: 'Seán O\'Brien', 15: 'Seamus Flanagan',
      7: 'Diarmaid Ó hAilpín', 1: 'Nickie Quaid', 5: 'Ruairí Mac Craith', 9: 'Darach Fahy', 14: 'Aaron Gillane',
    }
    m.teams.A.players = m.teams.A.players.map(p => ({ ...p, name: names[p.num] ?? '' }))
    return m
  }
  const m = irish()
  it('reads fadas and Irish spellings', () => {
    expect(parseCall('Hegarty point', m).num).toBe(10)
    expect(parseCall('Garrett point', m).num).toBe(10)
    expect(parseCall('Gerard hook', m).num).toBe(10)
  })
  it('matches a first name when no teammate shares it', () => {
    expect(parseCall('Keane wide', m).num).toBe(11)
    expect(parseCall('Tiger block', m).num).toBe(12)
    expect(parseCall('Dermot turnover', m).num).toBe(7)
    expect(parseCall('Rory tackle', m).num).toBe(5)
    expect(parseCall('Darragh puckout lost', m)).toMatchObject({ num: 9, action: 'Puckout' })
  })
  it('does not guess between two players with the same first name', () => {
    expect(parseCall('Shawn point', m).num).toBeNull()
    expect(parseCall('Finn point', m).num).toBe(2)
    expect(parseCall('O Brien point', m).num).toBe(13)
    expect(parseCall('Brien point', m).num).toBe(13)
  })
  it('reads Irish surname prefixes as they are said', () => {
    expect(parseCall('Halpin hook', m).num).toBe(7)
    expect(parseCall('McGrath point', m).num).toBe(5)
    expect(parseCall('Burke point', m).num).toBe(12)
    expect(parseCall('de Burca point', m).num).toBe(12)
  })
})

describe('call words are not names', () => {
  it('does not read "over the bar" as Barry', () => {
    const m = match()
    m.teams.A.players[3] = { num: 4, name: 'Barry Nash' }
    expect(parseCall('point over the bar', m).num).toBeNull()
    expect(parseCall('Gillane over the bar', m).num).toBe(14)
    expect(parseCall('Barry point', m).num).toBe(4)
  })
})

describe('a full half with the mic on', () => {
  const m = match()
  const withPlayers = (names: Record<number, string>, track: Match['track'] = 'A') => {
    const x = match(track)
    x.teams.A.players = x.teams.A.players.map(p => ({ ...p, name: names[p.num] ?? p.name }))
    return x
  }
  it('splits two calls said in one breath', () => {
    expect(splitCalls('Gillane point Quaid puckout lost', m)).toEqual(['Gillane point', 'Quaid puckout lost'])
    expect(splitCalls('Byrnes point free Galway puckout won Lynch turnover', m)).toEqual(['Byrnes point free', 'Galway puckout won', 'Lynch turnover'])
    expect(splitCalls('Gillane wide number 9 hook', m)).toEqual(['Gillane wide', 'number 9 hook'])
    expect(splitCalls('Lynch turnover Aaron Gillane point', m)).toEqual(['Lynch turnover', 'Aaron Gillane point'])
  })
  it('leaves one call whole', () => {
    for (const c of ['Gillane point', 'Byrnes point from the 65', 'Quaid puckout lost', 'Lynch won a free', 'gill on point over the bar', 'Cian Lynch turnover won', 'Lynch free won', 'Hegarty turnover lost', 'Galway puckout won'])
      expect(splitCalls(c, m)).toEqual([c])
  })
  it('asks which one when teammates share a surname', () => {
    const x = withPlayers({ 3: 'Dan Morrissey', 10: 'Tom Morrissey' })
    const p = parseCall('Morrissey point', x)
    expect(p).toMatchObject({ team: 'A', num: null, action: 'Point' })
    expect(p.flags).toHaveLength(1)
    expect(p.flags[0]).toContain('Dan Morrissey (3) or Tom Morrissey (10)')
    expect(parseCall('Tom Morrissey point', x)).toMatchObject({ num: 10, flags: [] })
    expect(parseCall('Morrissey number 3 wide', x)).toMatchObject({ num: 3, flags: [] })
  })
  it('flags two different players in one call', () => {
    expect(parseCall('Lynch to Gillane point', m).flags.join()).toContain('Two players')
  })
  it('knows chatter and undo from a call', () => {
    expect(isChatter(parseCall('ah ref would you look at that', m))).toBe(true)
    expect(isChatter(parseCall('Gillane', m))).toBe(false)
    expect(isChatter(parseCall('hook', m))).toBe(false)
    expect(isUndo('Scratch that')).toBe(true)
    expect(isUndo('undo that Gillane point')).toBe(false)
  })
  it('reads names the mic writes with fadas', () => {
    expect(parseCall('Gearóid Hegarty point', m)).toMatchObject({ num: 7, flags: [] })
    expect(parseCall('Seán point', withPlayers({ 2: 'Seán Finn' })).num).toBe(2)
  })
  it('does not take a distance as a jersey number', () => {
    expect(parseCall('point free from the 21', m).num).toBeNull()
    expect(parseCall('Galway point from 40 metres', m)).toMatchObject({ team: 'B', flags: [] })
  })
  it('reads number 3 and its sound-alikes', () => {
    expect(parseCall('number 3 won the puckout', m)).toMatchObject({ num: 3, action: 'Puckout', detail: 'Won' })
    expect(parseCall('number tree point', m).num).toBe(3)
    expect(parseCall('Lynch 3 won', m)).toMatchObject({ num: 9, action: 'Free won' })
  })
  it('flags a number that is not on the sheet', () => {
    expect(parseCall('number 27 point', m).flags.join()).toContain("isn't on the team sheet")
  })
  it('does not count a saved or missed goal chance as a goal', () => {
    expect(parseCall('Gillane goal chance saved', m).action).toBe('Saved')
    expect(parseCall('Gillane goal saved', m).action).toBe('Saved')
    expect(parseCall('Gillane goal chance wide', m).action).toBe('Wide')
    expect(parseCall('Gillane goal', m).action).toBe('Goal')
  })
  it('tells a free conceded from a free won', () => {
    expect(parseCall('Byrnes conceded free', m).action).toBe('Free conceded')
    expect(parseCall('free against Byrnes', m).action).toBe('Free conceded')
    expect(parseCall('Lynch won a free', m).action).toBe('Free won')
  })
  it('knows a club by part of its name, and "opposition"', () => {
    const x = match()
    x.teams.B = { ...x.teams.B, name: "St. Finbarr's", short: 'STF' }
    expect(parseCall("St Finbarr's point", x)).toMatchObject({ team: 'B', flags: [] })
    expect(parseCall('Finbarrs wide', x)).toMatchObject({ team: 'B', flags: [] })
    expect(parseCall('opposition point', x)).toMatchObject({ team: 'B', num: null, flags: [] })
    expect(parseCall('Whelan point', m)).toMatchObject({ team: 'B', num: null, flags: [] })
  })
  it('flags a stat that is not kept for the other team', () => {
    expect(parseCall('Galway turnover', m).flags.join()).toContain("isn't kept for Galway")
  })
})
