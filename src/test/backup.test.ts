import { describe, expect, it } from 'vitest'
import { backupJson, readSaved } from '../lib/backup'
import { newMatch } from '../lib/storage'

describe('backups', () => {
  it('round-trips every match and taught word, keeping ids', () => {
    const a = newMatch(), b = newMatch()
    const r = readSaved(backupJson([a, b], [{ heard: 'kill hen', meant: 'Gillane' }]))
    expect(r.backup).toBe(true)
    expect(r.matches.map(m => m.id)).toEqual([a.id, b.id])
    expect(r.taught).toEqual([{ heard: 'kill hen', meant: 'Gillane' }])
  })
  it('still opens a single saved match, as a new copy', () => {
    const a = newMatch()
    const r = readSaved(JSON.stringify(a))
    expect(r.backup).toBe(false)
    expect(r.matches[0].id).not.toBe(a.id)
  })
  it('rejects other files', () => {
    expect(() => readSaved('{"hello":1}')).toThrow()
  })
})
