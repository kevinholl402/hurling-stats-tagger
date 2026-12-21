import { describe, expect, it } from 'vitest'
import { callForTap, expired, tapForCall, PAIR_WINDOW_MS } from '../lib/pair'

describe('pairing calls and taps', () => {
  it('gives a tap the newest call inside the window', () => {
    const calls = [{ text: 'old', wall: 0, t: 0 }, { text: 'a', wall: 9000, t: 9 }, { text: 'b', wall: 10000, t: 10 }]
    expect(callForTap(calls, 11000)?.text).toBe('b')
    expect(callForTap(calls, 10000 + PAIR_WINDOW_MS + 1)).toBeNull()
  })
  it('gives a call the oldest tap still waiting', () => {
    const w = [{ id: '1', wall: 1000 }, { id: '2', wall: 2000 }]
    expect(tapForCall(w, 3000)?.id).toBe('1')
    expect(tapForCall(w, 1000 + PAIR_WINDOW_MS + 1)?.id).toBe('2')
  })
  it('expires items outside the window', () => {
    const r = expired([{ wall: 0 }, { wall: 5000 }], PAIR_WINDOW_MS + 1)
    expect(r.gone.length).toBe(1)
    expect(r.keep.length).toBe(1)
  })
})

describe('calls said in one breath', () => {
  it('go to taps in the order they were said', () => {
    const calls = [{ text: 'old', wall: 9000, t: 9, group: 1 }, { text: 'first', wall: 10000, t: 10, group: 2 }, { text: 'second', wall: 10000, t: 10, group: 2 }]
    expect(callForTap(calls, 11000)?.text).toBe('first')
  })
})
