import { useEffect, useMemo, useRef, useState } from 'react'
import Pitch from '../components/Pitch'
import { BackupNudge } from '../components/BackupStatus'
import type { Backup } from '../lib/useBackup'
import type { ClaudeSettings } from '../lib/claude'
import { useClaude } from '../lib/useClaude'
import VideoPlayer from '../components/VideoPlayer'
import type { PlayerHandle } from '../components/VideoPlayer'
import VideoChooser from '../components/VideoChooser'
import type { VideoSource } from '../lib/video'
import type { Action, Half, Match, MatchEvent, TeamId } from '../lib/types'
import { SHOTS } from '../lib/types'
import { bestGuess, isChatter, isUndo, parseCall, tracked } from '../lib/parse'
import type { Taught } from '../lib/parse'
import { callForTap, expired, PAIR_WINDOW_MS, tapForCall, withoutFlag } from '../lib/pair'
import type { PendingCall, Waiting } from '../lib/pair'
import { listen, speechSupported } from '../lib/speech'
import type { Listener } from '../lib/speech'
import { uid } from '../lib/storage'
import { loadSpot, saveSpot, videoKey } from '../lib/resume'
import { attackLabels, describe, eventDot } from '../lib/view'
import { fmtTime, matchTime, teamStats } from '../lib/stats'

interface Props {
  match: Match
  update: (fn: (m: Match) => Match) => void
  taught: Taught[]
  backup: Backup
  claude: ClaudeSettings
  video: VideoSource | null
  pickVideo: (f: File) => void
  setLink: (link: string) => boolean
  done: () => void
}

const WAITING = 'Waiting for a spoken call.'
const NO_CALL = 'No call heard for this tap. Set the player and action.'
const NO_TAP = 'No tap for this call. Tap the pitch in Review to place it.'
const QUICK: [Action, string][] = [
  ['Point', 'Point'], ['Wide', 'Wide'], ['Goal', 'Goal'], ['Puckout', 'Puckout'],
  ['Turnover won', 'Turnover won'], ['Turnover lost', 'Turnover lost'], ['Hook', 'Hook'], ['Block', 'Block'],
  ['Tackle', 'Tackle'], ['Free won', 'Free won'], ['Free conceded', 'Free conceded'], ['Saved', 'Shot saved'],
]

export default function Tag({ match, update, taught, backup, claude, video, pickVideo, setLink, done }: Props) {
  const vid = useRef<PlayerHandle>(null)
  // Pick up where this match was left: same half, same point in the video.
  const vkey = videoKey(video)
  const spot = useMemo(() => loadSpot(match.id), [match.id, vkey])
  const startAt = spot && spot.video === vkey ? spot.t : 0
  const [half, setHalf] = useState<Half>(spot?.half ?? 1)
  const halfRef = useRef(half)
  halfRef.current = half
  const [playing, setPlaying] = useState(false)
  const [now, setNow] = useState(0)
  const [rate, setRate] = useState(1)
  const [quick, setQuick] = useState<Action | null>(null)
  const [showButtons, setShowButtons] = useState(false)
  const [quickTeam, setQuickTeam] = useState<TeamId>(match.track === 'B' ? 'B' : 'A')
  const [mic, setMic] = useState(false)
  const [muted, setMuted] = useState(false)
  const [heard, setHeard] = useState('')
  const [understood, setUnderstood] = useState('')
  const [micError, setMicError] = useState('')
  const [trouble, setTrouble] = useState('')
  /** Video time when the current call started, so an untapped call is stamped when it was said. */
  const saidAt = useRef<number | null>(null)
  /** Recent talk with no call in it, kept only in case a tap turns out to belong to it. */
  const chatter = useRef<{ text: string; wall: number }[]>([])
  const closed = useRef(false)
  const calls = useRef<PendingCall[]>([])
  const waiting = useRef<Waiting[]>([])
  const listener = useRef<Listener | null>(null)
  const matchRef = useRef(match)
  matchRef.current = match
  const ai = useClaude(match, update, taught, claude, true)
  const taughtRef = useRef(taught)
  taughtRef.current = taught

  const vt = () => vid.current?.time() ?? 0

  function addEvent(e: MatchEvent) {
    update(m => ({ ...m, events: [...m.events, e] }))
  }
  function patchEvent(id: string, fn: (e: MatchEvent) => MatchEvent) {
    update(m => ({ ...m, events: m.events.map(e => (e.id === id ? fn(e) : e)) }))
  }

  function fromCall(text: string, alts?: string[]): Pick<MatchEvent, 'team' | 'num' | 'action' | 'detail' | 'flags' | 'said' | 'alts'> {
    const p = parseCall(text, matchRef.current, taughtRef.current)
    return { team: p.team, num: p.num, action: p.action, detail: p.detail, flags: p.flags, said: text, ...(p.flags.length && alts?.length ? { alts } : {}) }
  }

  function onTap(x: number, y: number) {
    const wall = Date.now()
    const t = vt()
    if (quick) {
      const needsPlayer = tracked(match, quickTeam)
      addEvent({
        id: uid(), half, t, team: quickTeam, num: null, action: quick,
        detail: SHOTS.includes(quick) ? 'Play' : quick === 'Puckout' ? 'Won' : '',
        x, y, said: '', origin: 'button', flags: needsPlayer ? ['Tagged with a button. Pick the player.'] : [],
      })
      setQuick(null)
      return
    }
    const c = callForTap(calls.current, wall)
    if (c) {
      calls.current = calls.current.filter(x => x !== c)
      addEvent({ id: uid(), half, t, x, y, origin: 'voice', ...fromCall(c.text, c.alts) })
      return
    }
    const id = uid()
    addEvent({ id, half, t, team: null, num: null, action: null, detail: '', x, y, said: '', origin: 'voice', flags: [mic ? WAITING : NO_CALL] })
    if (mic) waiting.current.push({ id, wall })
  }

  function onCall(guesses: string[]) {
    const t = saidAt.current ?? vt()
    saidAt.current = null
    if (isUndo(guesses[0])) {
      setHeard(guesses[0])
      setUnderstood(undo() ? 'Last tag removed' : 'Nothing to undo')
      return
    }
    const m = matchRef.current
    const { calls: heardCalls, text } = bestGuess(guesses, m, taughtRef.current)
    setHeard(text)
    const wall = Date.now()
    const read = heardCalls.map(c => ({ c, p: parseCall(c, m, taughtRef.current) })).filter(x => !isChatter(x.p))
    if (!read.length) {
      // Talk with no player, team or action in it. The mic is on all half, so it isn't logged.
      chatter.current = [...chatter.current.filter(x => wall - x.wall < 3 * PAIR_WINDOW_MS), { text, wall }]
      setUnderstood('No player or action in that, so not logged')
      return
    }
    setUnderstood(read.map(({ p }) => describe(m, { ...p, action: p.action } as MatchEvent)).join('  +  '))
    const alts = heardCalls.length === 1 ? guesses.filter(g => g !== text) : undefined
    for (const { c } of read) {
      const w = tapForCall(waiting.current, wall)
      if (w) {
        waiting.current = waiting.current.filter(x => x !== w)
        const parsed = fromCall(c, alts)
        patchEvent(w.id, e => ({ ...withoutFlag(e, WAITING), ...parsed, flags: parsed.flags }))
      } else if (closed.current) {
        untapped({ text: c, wall, t, half: halfRef.current, alts })
      } else calls.current.push({ text: c, wall, t, group: wall, half: halfRef.current, alts })
    }
  }

  /** A call nobody tapped for: logged without a position, to place in Review. */
  function untapped(call: PendingCall) {
    const parsed = fromCall(call.text, call.alts)
    addEvent({ id: uid(), half: call.half ?? half, t: call.t, x: null, y: null, origin: 'voice', ...parsed, flags: [...parsed.flags, NO_TAP] })
  }
  /** A tap no call came for: keep any talk heard around it, as the best clue to what it was. */
  function uncalled(w: Waiting) {
    const near = chatter.current.filter(c => Math.abs(c.wall - w.wall) <= PAIR_WINDOW_MS).pop()
    patchEvent(w.id, e => {
      const x = withoutFlag(e, WAITING)
      return near ? { ...x, ...fromCall(near.text) } : { ...x, flags: [...x.flags, NO_CALL] }
    })
  }

  // Sweep: calls with no tap and taps with no call, once the window has passed.
  const nowRef = useRef(0)
  useEffect(() => {
    let n = 0
    const id = setInterval(() => {
      const t = Date.now()
      const c = expired(calls.current, t)
      calls.current = c.keep
      c.gone.forEach(untapped)
      const w = expired(waiting.current, t)
      waiting.current = w.keep
      w.gone.forEach(uncalled)
      nowRef.current = vt()
      setNow(nowRef.current)
      if (++n % 10 === 0) remember()
    }, 500)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [half, vkey])

  function remember() {
    if (vkey && nowRef.current > 0) saveSpot(match.id, { half: halfRef.current, t: nowRef.current, video: vkey })
  }

  // Leaving this screen: finish off anything still waiting for its other half, and keep the place.
  const leave = useRef(() => {})
  leave.current = () => {
    closed.current = true
    remember()
    calls.current.splice(0).forEach(untapped)
    waiting.current.splice(0).forEach(uncalled)
  }
  useEffect(() => { closed.current = false; return () => leave.current() }, [])

  function toggleMic() {
    if (mic) {
      listener.current?.stop()
      listener.current = null
      setMic(false)
      setHeard('')
      setUnderstood('')
      setTrouble('')
      return
    }
    setMicError('')
    const l = listen({ onFinal: onCall, onInterim: s => {
        if (!s) return
        saidAt.current ??= vt()
        setHeard(s + '…')
        setUnderstood('')
      }, onTrouble: setTrouble, onError: msg => { listener.current = null; setTrouble(''); setMicError(msg); setMic(false) } })
    if (!l) { setMicError('This browser has no built-in speech recognition. Use Chrome or Edge, or tag with the buttons.'); return }
    listener.current = l
    setMic(true)
    setMuted(true)
  }
  useEffect(() => () => listener.current?.stop(), [])

  const togglePlay = () => vid.current?.toggle()
  const seek = (d: number) => { if (vid.current) { vid.current.seek(vid.current.time() + d); setNow(vid.current.time()) } }
  function cycleRate() {
    const next = rate === 1 ? 1.5 : rate === 1.5 ? 2 : rate === 2 ? 0.5 : 1
    setRate(next)
    vid.current?.setRate(next)
  }

  // Keyboard: space plays and pauses, arrows skip.
  useEffect(() => {
    function key(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.code === 'Space') { e.preventDefault(); togglePlay() }
      else if (e.code === 'ArrowLeft') { e.preventDefault(); seek(e.shiftKey ? -1 : -5) }
      else if (e.code === 'KeyM') { e.preventDefault(); setMuted(m => !m) }
      else if (e.code === 'ArrowRight') { e.preventDefault(); seek(e.shiftKey ? 1 : 5) }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  const recent = [...match.events].filter(e => e.half === half).sort((a, b) => b.t - a.t)
  const labels = attackLabels(match, half)
  const A = teamStats(match, match.events, 'A'), B = teamStats(match, match.events, 'B')
  const dash = (ok: boolean, v: string | number) => (ok ? String(v) : '–')
  const totals: [string, string, string][] = [
    ['Score', A.score, B.score],
    ['Shot success', dash(A.tracked, A.success === null ? '–' : A.success + '%'), dash(B.tracked, B.success === null ? '–' : B.success + '%')],
    ['Wides', String(A.wides), String(B.wides)],
    ['Own puckouts won', `${A.puckoutsWon}/${A.puckouts}`, `${B.puckoutsWon}/${B.puckouts}`],
    ['Turnovers won', dash(A.tracked, A.turnoversWon), dash(B.tracked, B.turnoversWon)],
  ]

  const start = match.throwIn?.[half]
  function markThrowIn() {
    const t = vt()
    update(m => ({ ...m, throwIn: { ...m.throwIn, [half]: t } }))
  }

  /** Takes back the newest thing: a call still waiting for its tap, or else the last tag in this half. */
  function undo(): boolean {
    if (calls.current.pop()) return true
    const last = [...matchRef.current.events].reverse().find(e => e.half === halfRef.current)
    if (!last) return false
    waiting.current = waiting.current.filter(w => w.id !== last.id)
    update(m => ({ ...m, events: m.events.filter(e => e.id !== last.id) }))
    return true
  }

  // Well past the length of a half and still tagging the 1st: the switch was probably missed.
  const overrun = half === 1 && start !== undefined && now - start > 45 * 60

  return (
    <div className="tag">
      <section className="col gap grow minw0">
        {video ? (
          <VideoPlayer ref={vid} key={vkey} source={video} muted={muted} startAt={startAt} onPlaying={setPlaying} />
        ) : (
          <div className="video empty">
            <p>Choose the match video to start tagging.</p>
            <VideoChooser pickVideo={pickVideo} setLink={setLink} current={match.videoName ? `Last used: ${match.videoName}` : undefined} />
          </div>
        )}
        <div className="row gap center wrap">
          <button className="btn" onClick={() => seek(-5)} aria-label="Back 5 seconds">↺ 5s</button>
          <button className="btn strong wide" onClick={togglePlay} disabled={!video}>{playing ? '❚❚ Pause' : '▶ Play'}</button>
          <button className="btn" onClick={() => seek(5)} aria-label="Forward 5 seconds">5s ↻</button>
          <button className="btn ghost" onClick={cycleRate} title="Playback speed">{rate}×</button>
          <button className="btn ghost" onClick={() => setMuted(m => !m)} aria-pressed={muted} disabled={!video} title={muted ? 'Sound off (M)' : 'Sound on (M)'} aria-label={muted ? 'Sound off' : 'Sound on'}>{muted ? '🔇' : '🔊'}</button>
          <div className="seg" role="group" aria-label="Half">
            {([1, 2] as Half[]).map(h => <button key={h} className={half === h ? 'on' : ''} aria-pressed={half === h} onClick={() => setHalf(h)}>{h === 1 ? '1st half' : '2nd half'}</button>)}
          </div>
          <span className="clock" title={start === undefined ? 'Video time' : `Video time ${fmtTime(now)}`}>{matchTime(match, half, now)}</span>
        </div>
        {overrun && (
          <div className="card row gap center wrap attention" role="status">
            <span className="grow small"><strong>Is this the 2nd half?</strong> The clock is past 45 minutes. Switch over so the direction of play and the times stay right.</span>
            <button className="btn primary" onClick={() => setHalf(2)}>Switch to 2nd half</button>
          </div>
        )}
        {half === 2 && match.events.length > 0 && <BackupNudge b={backup} when="Half time" />}
        {start === undefined ? (
          <div className="card row gap center wrap attention">
            <span className="grow small">First, play to the <strong>{half === 1 ? '1st' : '2nd'} half throw-in</strong>, pause and press the button, so times show the match clock.</span>
            <button className="btn primary" onClick={markThrowIn} disabled={!video}>⚑ Mark {half === 1 ? '1st' : '2nd'} half throw-in</button>
          </div>
        ) : (
          <p className="small muted slim">⚑ Throw-in marked at video {fmtTime(start)}. <button className="linkbtn" onClick={() => vid.current?.seek(start)}>Go to it</button> · <button className="linkbtn" onClick={markThrowIn}>Move it to now</button></p>
        )}
        <div className="card mic">
          <button className={'btn ' + (mic ? 'live' : 'primary')} onClick={toggleMic} aria-pressed={mic}>{mic ? '● Mic on: tap to stop' : '🎙 Start microphone'}</button>
          <div className="heard">
            <span className="muted small">{mic ? 'Heard:' : speechSupported() ? 'Mic off. Buttons still work.' : 'Speech needs Chrome or Edge. Buttons still work.'}</span>
            <span>{heard}</span>
            {understood && <span className="small muted" role="status">→ {understood}</span>}
          </div>
        </div>
        {trouble && <p className="flagtext" role="alert">{trouble}</p>}
        {micError && <p className="flagtext" role="alert">{micError}</p>}
        {ai.ready && (ai.busy > 0 || ai.error || ai.fixed > 0) && (
          <p className={'small ' + (ai.error ? 'flagtext' : 'muted')} role="status">
            {ai.error || (ai.busy > 0 ? `Claude is reading ${ai.busy} unclear call${ai.busy === 1 ? '' : 's'}…` : `Claude has filled in ${ai.fixed} unclear call${ai.fixed === 1 ? '' : 's'}.`)}
          </p>
        )}
        <details className="card">
          <summary>Running totals</summary>
          <div className="totals" style={{ marginTop: 10 }}>
            {totals.map(([l, a, b]) => (
              <div key={l} className="tile"><span className="small muted">{l}</span><strong><span style={{ color: match.teams.A.color }}>{a}</span> · <span style={{ color: match.teams.B.color }}>{b}</span></strong></div>
            ))}
          </div>
        </details>
        <details>
          <summary className="small muted">Keyboard shortcuts</summary>
          <p className="muted small">Space plays and pauses. Arrow keys skip 5 seconds (hold Shift for 1). M mutes the video; it mutes itself when you start the mic. Pause whenever you like: each tag gets the video time of your tap. Say “scratch that” to remove the last tag.</p>
        </details>
      </section>

      <aside className="col gap side">
        <Pitch dots={recent.slice(0, 12).map(e => eventDot(match, e)).filter(d => d !== null)} onTap={onTap} leftLabel={labels.left} rightLabel={labels.right} />
        <p className="small">{quick ? <strong>Now tap the pitch where the {quick.toLowerCase()} happened.</strong> : 'Say who and what, then tap where it happened. Say “scratch that” to undo.'}</p>
        <details className="card" open={showButtons || !!quick} onToggle={e => setShowButtons((e.target as HTMLDetailsElement).open)}>
          <summary>Tag with a button instead</summary>
          <div className="col gap" style={{ marginTop: 10 }}>
            <div className="seg" role="group" aria-label="Team for button tags">
              {(['A', 'B'] as TeamId[]).map(t => <button key={t} className={quickTeam === t ? 'on' : ''} aria-pressed={quickTeam === t} onClick={() => setQuickTeam(t)}>{match.teams[t].name}</button>)}
            </div>
            <div className="quick">
              {QUICK.filter(([a]) => tracked(match, quickTeam) || ['Point', 'Goal', 'Wide', 'Puckout'].includes(a)).map(([a, l]) => (
                <button key={a} className={'btn' + (quick === a ? ' strong' : '')} aria-pressed={quick === a} onClick={() => setQuick(q => (q === a ? null : a))}>{l}</button>
              ))}
            </div>
          </div>
        </details>
        <div className="feed">
          {recent.length === 0 && <p className="muted">Nothing tagged in this half yet.</p>}
          {recent.slice(0, 40).map(e => (
            <div key={e.id} className={'feeditem' + (e.flags.length ? ' flagged' : '')}>
              <span className="muted small mono">{matchTime(match, e.half, e.t)}</span>
              <span className="grow">{e.said ? `“${e.said}”` : describe(match, e)}<br /><span className="small muted">{e.said ? describe(match, e) : ''}{e.flags.length ? ' · check in Review' : ''}</span></span>
            </div>
          ))}
        </div>
        <div className="row gap">
          <button className="btn grow" onClick={undo}>Undo last tag</button>
          <button className="btn strong grow" onClick={done}>Done: go to Review</button>
        </div>
      </aside>
    </div>
  )
}
