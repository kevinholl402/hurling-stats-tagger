import { useEffect, useRef, useState } from 'react'
import type { Match, MatchEvent } from './types'
import type { Taught } from './parse'
import type { ClaudeSettings } from './claude'
import { CLAUDE_FLAG, claudeError, needsReading, readCall } from './claude'

/** Sends calls the built-in reader could not work out to Claude, one at a time, and fills in its answer. */
export function useClaude(match: Match, update: (fn: (m: Match) => Match) => void, taught: Taught[], settings: ClaudeSettings, auto: boolean) {
  const sent = useRef(new Set<string>())
  const [busy, setBusy] = useState(0)
  const [error, setError] = useState('')
  const [fixed, setFixed] = useState(0)
  const ready = settings.on && !!settings.apiKey.trim()

  async function read(e: MatchEvent) {
    sent.current.add(e.id)
    setBusy(n => n + 1)
    try {
      const r = await readCall(settings.apiKey.trim(), match, e.said, taught, e.alts)
      if (r) {
        setFixed(n => n + 1)
        update(m => ({
          ...m,
          events: m.events.map(x => {
            // Leave it alone if it was fixed by hand while Claude was reading.
            if (x.id !== e.id || x.said !== e.said || !needsReading(x)) return x
            const keep = x.flags.filter(f => f.startsWith('No tap') || f.startsWith('No call') || f.startsWith('Waiting'))
            return { ...x, team: r.team ?? x.team, num: r.num ?? (r.team && r.team !== x.team ? null : x.num), action: r.action ?? x.action, detail: r.action ? r.detail : x.detail, flags: r.confident ? keep : [...keep, CLAUDE_FLAG] }
          }),
        }))
      }
      setError('')
    } catch (err) {
      setError(claudeError(err))
    } finally {
      setBusy(n => n - 1)
    }
  }

  const waiting = match.events.filter(e => needsReading(e) && !sent.current.has(e.id))

  // While tagging: read each new unclear call as soon as it lands.
  useEffect(() => {
    if (!auto || !ready) return
    for (const e of waiting) void read(e)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, ready, waiting.map(e => e.id).join()])

  return {
    ready,
    busy,
    error,
    fixed,
    unclear: match.events.filter(needsReading).length,
    readAll: () => { for (const e of match.events.filter(needsReading)) void read(e) },
  }
}
