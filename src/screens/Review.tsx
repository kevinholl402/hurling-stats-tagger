import { useRef, useState } from 'react'
import Pitch from '../components/Pitch'
import VideoPlayer from '../components/VideoPlayer'
import type { PlayerHandle } from '../components/VideoPlayer'
import type { VideoSource } from '../lib/video'
import type { Action, Half, Match, MatchEvent, TeamId } from '../lib/types'
import { ACTIONS, LIMITED, PUCK_RESULTS, SHOTS, SOURCES } from '../lib/types'
import { tracked } from '../lib/parse'
import { uid } from '../lib/storage'
import { isShot, matchTime, lengthOf, LENGTHS, puckoutDepth, shotDistance } from '../lib/stats'
import { attackLabels, describe, eventDot, teamColor } from '../lib/view'

interface Props {
  match: Match
  update: (fn: (m: Match) => Match) => void
  video: VideoSource | null
}

type Filter = 'all' | 'flagged' | 'shots' | 'puckouts' | 'defence'
const DEFENCE: Action[] = ['Turnover won', 'Turnover lost', 'Hook', 'Block', 'Tackle']

export default function Review({ match, update, video }: Props) {
  const vid = useRef<PlayerHandle>(null)
  const [half, setHalf] = useState<Half>(1)
  const [filter, setFilter] = useState<Filter>('all')
  const [selId, setSelId] = useState<string | null>(null)

  const inHalf = [...match.events].filter(e => e.half === half).sort((a, b) => a.t - b.t)
  const flaggedAll = match.events.filter(e => e.flags.length)
  const test: Record<Filter, (e: MatchEvent) => boolean> = {
    all: () => true,
    flagged: e => e.flags.length > 0,
    shots: isShot,
    puckouts: e => e.action === 'Puckout',
    defence: e => !!e.action && DEFENCE.includes(e.action),
  }
  const shown = inHalf.filter(test[filter])
  const sel = match.events.find(e => e.id === selId) ?? null

  function patch(fn: (e: MatchEvent) => MatchEvent) {
    if (!sel) return
    update(m => ({ ...m, events: m.events.map(e => (e.id === sel.id ? fn(e) : e)) }))
  }

  function pick(e: MatchEvent) {
    setSelId(e.id)
    if (e.half !== half) setHalf(e.half)
  }

  function nextFlag() {
    const list = [...flaggedAll].sort((a, b) => a.half - b.half || a.t - b.t)
    if (!list.length) return
    const i = sel ? list.findIndex(e => e.id === sel.id) : -1
    pick(list[(i + 1) % list.length])
  }

  function playMoment() {
    if (!sel || !vid.current) return
    vid.current.seek(sel.t - 4)
    vid.current.play()
  }

  function addMissed() {
    const t = vid.current?.time() ?? sel?.t ?? 0
    const e: MatchEvent = { id: uid(), half, t, team: match.track === 'B' ? 'B' : 'A', num: null, action: null, detail: '', x: null, y: null, said: '', origin: 'manual', flags: ['Added by hand. Set the player and action, then tap where it happened.'] }
    update(m => ({ ...m, events: [...m.events, e] }))
    setSelId(e.id)
  }

  const labels = attackLabels(match, half)
  const dots = shown.map(e => eventDot(match, e, { selected: e.id === selId, dim: !!selId && e.id !== selId })).filter(d => d !== null)
  const players = sel?.team ? match.teams[sel.team].players : []
  const teamTracked = sel?.team ? tracked(match, sel.team) : true
  const actions = teamTracked ? ACTIONS : LIMITED
  const shot = !!sel?.action && SHOTS.includes(sel.action)
  const puck = sel?.action === 'Puckout'
  let where = ''
  if (sel && shot) { const d = shotDistance(match, sel); if (d !== null) where = `${Math.round(d)}m from goal` }
  if (sel && puck) { const d = puckoutDepth(match, sel); if (d !== null) where = LENGTHS[lengthOf(d)].split(' (')[0] + ' puckout' }
  const lastT = Math.max(60, ...inHalf.map(e => e.t))

  return (
    <div className="review">
      <div className="row gap wrap center">
        <div className="seg" role="group" aria-label="Half">
          {([1, 2] as Half[]).map(h => <button key={h} className={half === h ? 'on' : ''} aria-pressed={half === h} onClick={() => { setHalf(h); setSelId(null) }}>{h === 1 ? '1st half' : '2nd half'}</button>)}
        </div>
        <div className="seg" role="group" aria-label="Filter">
          {([['all', 'All'], ['flagged', `To check (${inHalf.filter(e => e.flags.length).length})`], ['shots', 'Shots'], ['puckouts', 'Puckouts'], ['defence', 'Defence']] as [Filter, string][]).map(([id, l]) => (
            <button key={id} className={filter === id ? 'on' : ''} aria-pressed={filter === id} onClick={() => setFilter(id)}>{l}</button>
          ))}
        </div>
        {flaggedAll.length > 0
          ? <button className="btn primary push" onClick={nextFlag}>Check next ({flaggedAll.length} left)</button>
          : <span className="push okText bold">Nothing left to check.</span>}
      </div>

      <div className="timeline" aria-label="Timeline">
        {shown.map(e => (
          <button key={e.id} className={'mark' + (e.id === selId ? ' sel' : '')} title={`${matchTime(match, e.half, e.t)} ${describe(match, e)}`} aria-label={`${matchTime(match, e.half, e.t)} ${describe(match, e)}`}
            style={{ left: `calc(${Math.min(e.t / lastT, 1)} * (100% - 16px) + 2px)`, background: e.flags.length ? '#e07a1f' : teamColor(match, e.team) }} onClick={() => pick(e)} />
        ))}
      </div>

      <div className="review-main">
        <div className="col gap grow minw0">
          <Pitch dots={dots} onDot={id => setSelId(id)} onTap={(x, y) => patch(e => ({ ...e, x, y, flags: e.flags.filter(f => !f.startsWith('No tap')) }))} leftLabel={labels.left} rightLabel={labels.right} />
          <p className="small muted">{sel ? 'Tap the pitch to move this event. Tap a dot to pick another.' : 'Tap a dot, a timeline mark or a row in the list.'}</p>
        </div>

        <aside className="col gap side">
          {video
            ? <VideoPlayer ref={vid} source={video} controls />
            : <p className="muted small card">Choose the video in Setup to watch each moment from here.</p>}
          <div className="card col gap">
            {sel ? (
              <>
                <div className="row between center">
                  <strong className="big mono">{matchTime(match, sel.half, sel.t)}</strong>
                  <span className="muted small">{where}</span>
                </div>
                {sel.said && <p className="said">“{sel.said}”</p>}
                <button className="btn" onClick={playMoment} disabled={!video}>▶ Watch this moment</button>
                {sel.flags.map(f => <p key={f} className="flagtext small">{f}</p>)}
                <div className="row gap">
                  <label className="field grow">Team
                    <select value={sel.team ?? ''} onChange={e => { const t = (e.target.value || null) as TeamId | null; patch(x => ({ ...x, team: t, num: null })) }}>
                      <option value="">Choose…</option>
                      <option value="A">{match.teams.A.name}</option>
                      <option value="B">{match.teams.B.name}</option>
                    </select>
                  </label>
                  <label className="field grow">Player
                    <select value={sel.num ?? ''} disabled={!sel.team} onChange={e => patch(x => ({ ...x, num: e.target.value === '' ? null : Number(e.target.value) }))}>
                      <option value="">{teamTracked ? 'Choose…' : 'Team only'}</option>
                      {teamTracked && players.map(p => <option key={p.num} value={p.num}>{p.num} {p.name}</option>)}
                    </select>
                  </label>
                </div>
                <div className="row gap">
                  <label className="field grow">Action
                    <select value={sel.action ?? ''} onChange={e => {
                      const a = (e.target.value || null) as Action | null
                      patch(x => ({ ...x, action: a, detail: a && SHOTS.includes(a) ? (x.action && SHOTS.includes(x.action) ? x.detail : 'Play') : a === 'Puckout' ? 'Won' : '' }))
                    }}>
                      <option value="">Choose…</option>
                      {actions.map(a => <option key={a} value={a}>{a}</option>)}
                    </select>
                  </label>
                  {(shot || puck) && (
                    <label className="field grow">{shot ? 'From' : 'Result'}
                      <select value={sel.detail} onChange={e => patch(x => ({ ...x, detail: e.target.value }))}>
                        {(shot ? SOURCES : PUCK_RESULTS).map(o => <option key={o} value={o}>{o}</option>)}
                      </select>
                    </label>
                  )}
                </div>
                <div className="row gap center">
                  <span className="small muted">Time</span>
                  <button className="btn small" onClick={() => patch(x => ({ ...x, t: Math.max(0, x.t - 1) }))}>−1s</button>
                  <button className="btn small" onClick={() => patch(x => ({ ...x, t: x.t + 1 }))}>+1s</button>
                  {video && <button className="btn small" onClick={() => patch(x => ({ ...x, t: vid.current?.time() ?? x.t }))}>Set to video time</button>}
                </div>
                <div className="row gap">
                  <button className="btn ok grow" onClick={() => patch(x => ({ ...x, flags: [] }))}>Looks right</button>
                  <button className="btn" onClick={() => { update(m => ({ ...m, events: m.events.filter(e => e.id !== sel.id) })); setSelId(null) }}>Delete</button>
                </div>
              </>
            ) : <p className="muted">Pick an event to check or change it, or press Check next.</p>}
          </div>
          <div className="list">
            {shown.map(e => (
              <button key={e.id} className={'listrow' + (e.id === selId ? ' sel' : '')} onClick={() => pick(e)}>
                <span className="mono muted">{matchTime(match, e.half, e.t)}</span>
                <span className="swatch" style={{ background: e.flags.length ? '#e07a1f' : teamColor(match, e.team) }} />
                <span className="grow ellipsis">{describe(match, e)}</span>
                {e.flags.length > 0 && <span className="flagtext bold small">CHECK</span>}
              </button>
            ))}
            {shown.length === 0 && <p className="muted small">No events here yet.</p>}
          </div>
          <button className="btn dashed" onClick={addMissed}>+ Add a missed event</button>
        </aside>
      </div>
    </div>
  )
}
