// Where you were in each match's video, so tagging picks up from the same spot.
// Kept apart from the match itself: it changes all the time and doesn't belong in backups.
import type { Half } from './types'
import type { VideoSource } from './video'

const KEY = 'hurling-stats-tagger.resume.v1'

export interface Spot {
  half: Half
  /** Video time in seconds, for the video named in `video`. */
  t: number
  video: string
}

export const videoKey = (v: VideoSource | null) => (!v ? '' : v.kind === 'youtube' ? 'yt:' + v.id : v.name)

function all(): Record<string, Spot> {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return o && typeof o === 'object' && !Array.isArray(o) ? o : {}
  } catch {
    return {}
  }
}

export function loadSpot(matchId: string): Spot | null {
  const s = all()[matchId]
  return s && typeof s.t === 'number' && (s.half === 1 || s.half === 2) ? s : null
}

export function saveSpot(matchId: string, spot: Spot): void {
  try { localStorage.setItem(KEY, JSON.stringify({ ...all(), [matchId]: spot })) } catch { /* ignore */ }
}
