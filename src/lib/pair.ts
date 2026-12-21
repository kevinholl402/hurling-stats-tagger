import type { Half, MatchEvent } from './types'

/** How far apart (in real seconds) a spoken call and a tap can be and still pair. */
export const PAIR_WINDOW_MS = 6000

export interface PendingCall {
  text: string
  wall: number
  /** Video time when the words were heard. */
  t: number
  /** Calls heard in one breath share a group and are used in the order they were said. */
  group?: number
  half?: Half
  alts?: string[]
}

export interface Waiting {
  /** Event id of a tap waiting for its call. */
  id: string
  wall: number
}

/** When a tap lands: the newest unpaired call heard within the window, if any. Of several said in one breath, the first. */
export function callForTap(calls: PendingCall[], now: number): PendingCall | null {
  const recent = calls.filter(c => now - c.wall <= PAIR_WINDOW_MS)
  const last = recent[recent.length - 1]
  if (!last) return null
  return (last.group !== undefined && recent.find(c => c.group === last.group)) || last
}

/** When a call is heard: the oldest tap still waiting within the window, if any. */
export function tapForCall(waiting: Waiting[], now: number): Waiting | null {
  const recent = waiting.filter(w => now - w.wall <= PAIR_WINDOW_MS)
  return recent.length ? recent[0] : null
}

export function expired<T extends { wall: number }>(items: T[], now: number): { keep: T[]; gone: T[] } {
  const keep: T[] = [], gone: T[] = []
  for (const i of items) (now - i.wall > PAIR_WINDOW_MS ? gone : keep).push(i)
  return { keep, gone }
}

export function withoutFlag(e: MatchEvent, flag: string): MatchEvent {
  return { ...e, flags: e.flags.filter(f => f !== flag) }
}
