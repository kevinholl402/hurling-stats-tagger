import { useState } from 'react'
import type { VideoSource } from '../lib/video'
import VideoChooser from '../components/VideoChooser'
import TaughtWords from '../components/TaughtWords'
import ClaudeSettingsCard from '../components/ClaudeSettingsCard'
import type { ClaudeSettings } from '../lib/claude'
import type { Taught } from '../lib/parse'
import type { Match, TeamId } from '../lib/types'
import { parseSheet } from '../lib/sheet'
import { readSaved } from '../lib/backup'
import { download, safeFileName } from '../lib/view'
import { toCsv } from '../lib/stats'

interface Props {
  match: Match
  matches: Match[]
  update: (fn: (m: Match) => Match) => void
  video: VideoSource | null
  pickVideo: (f: File) => void
  setLink: (link: string) => boolean
  taught: Taught[]
  setTaught: (fn: (t: Taught[]) => Taught[]) => void
  claude: ClaudeSettings
  setClaude: (s: ClaudeSettings) => void
  select: (id: string) => void
  create: () => void
  restore: (matches: Match[], taught: Taught[]) => void
  remove: (id: string) => void
  go: () => void
}

export default function Setup({ match, matches, update, video, pickVideo, setLink, taught, setTaught, claude, setClaude, select, create, restore, remove, go }: Props) {
  const [paste, setPaste] = useState<Record<TeamId, string>>({ A: '', B: '' })
  const [msg, setMsg] = useState('')
  const [pasting, setPasting] = useState<Record<TeamId, boolean>>({ A: false, B: false })
  const [step, setStep] = useState(() => (match.events.length ? 3 : 0))

  const setTeam = (t: TeamId, patch: Partial<Match['teams']['A']>) =>
    update(m => ({ ...m, teams: { ...m.teams, [t]: { ...m.teams[t], ...patch } } }))

  const setPlayer = (t: TeamId, num: number, name: string) =>
    update(m => {
      const players = m.teams[t].players.map(p => (p.num === num ? { ...p, name } : p))
      return { ...m, teams: { ...m.teams, [t]: { ...m.teams[t], players } } }
    })

  const addSub = (t: TeamId) =>
    update(m => {
      const ps = m.teams[t].players
      const next = Math.max(15, ...ps.map(p => p.num)) + 1
      return { ...m, teams: { ...m.teams, [t]: { ...m.teams[t], players: [...ps, { num: next, name: '' }] } } }
    })

  const applyPaste = (t: TeamId) => {
    const { players: rows, numbered } = parseSheet(paste[t])
    if (!rows.length) { setMsg('No player names found in that text. Put one player on each line, such as "1 Darach Fahy".'); return }
    update(m => {
      const byNum = new Map(m.teams[t].players.map(p => [p.num, p]))
      for (const r of rows) byNum.set(r.num, { num: r.num, name: r.name })
      const players = [...byNum.values()].sort((a, b) => a.num - b.num)
      return { ...m, teams: { ...m.teams, [t]: { ...m.teams[t], players } } }
    })
    setPaste(p => ({ ...p, [t]: '' }))
    setPasting(p => ({ ...p, [t]: false }))
    setMsg(`Added ${rows.length} players to ${match.teams[t].name}.` + (numbered ? '' : ' The list had no numbers, so they are numbered in order. Check them against the jerseys.'))
  }

  const track = (id: Match['track']) => update(m => ({ ...m, track: id }))

  async function importFile(f: File) {
    try {
      const r = readSaved(await f.text())
      restore(r.matches, r.taught)
      setMsg(r.backup ? `Backup opened: ${r.matches.length} match${r.matches.length === 1 ? '' : 'es'} restored.` : 'Match imported.')
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Could not read that file.')
    }
  }

  const named = (t: TeamId) => match.teams[t].players.filter(p => p.name.trim()).length
  const shown: TeamId[] = match.track === 'both' ? ['A', 'B'] : [match.track]
  const other: TeamId | null = match.track === 'both' ? null : match.track === 'A' ? 'B' : 'A'
  const STEPS = ['Match & video', 'Teams', 'Players', 'Ready']
  const next = () => { setMsg(''); setStep(s => Math.min(3, s + 1)) }
  const back = () => { setMsg(''); setStep(s => Math.max(0, s - 1)) }

  function playerCard(t: TeamId, optional: boolean) {
    const team = match.teams[t]
    const usePaste = pasting[t] || named(t) === 0
    return (
      <section key={t} className="card col gap">
        <div className="row between center">
          <h3 style={{ color: team.color, margin: 0 }}>{team.name}</h3>
          <span className="muted small">{named(t)} named{optional ? ' (optional)' : ''}</span>
        </div>
        {usePaste && (
          <div className="col gap">
            <span className="small">Paste the team sheet, with or without numbers. Clubs in brackets are left out.</span>
            <textarea rows={6} value={paste[t]} placeholder={'1 Nickie Quaid\n2 Seán Finn\n…\n14 Aaron Gillane'} onChange={e => setPaste(p => ({ ...p, [t]: e.target.value }))} />
            <div className="row gap">
              <button className="btn primary" onClick={() => applyPaste(t)} disabled={!paste[t].trim()}>Use these names</button>
            </div>
          </div>
        )}
        <details open={!usePaste}>
          <summary>{usePaste ? 'Or type them one by one' : 'Edit names'}</summary>
          <div className="players">
            {team.players.map(p => (
              <label key={p.num} className="player">
                <span className="num">{p.num}</span>
                <input value={p.name} placeholder="Name" aria-label={`${team.name} number ${p.num} name`} onChange={e => setPlayer(t, p.num, e.target.value)} />
              </label>
            ))}
          </div>
          <div className="row gap wrap" style={{ marginTop: 8 }}>
            <button className="btn small" onClick={() => addSub(t)}>+ Add a sub</button>
            {!usePaste && <button className="btn small ghost" onClick={() => setPasting(p => ({ ...p, [t]: true }))}>Paste a new sheet</button>}
          </div>
        </details>
      </section>
    )
  }

  return (
    <div className="setup">
      <div className="row gap wrap center matchbar">
        <label className="field grow">Match
          <select value={match.id} onChange={e => { select(e.target.value); setStep(0) }}>
            {matches.map(m => <option key={m.id} value={m.id}>{m.name} · {m.date}</option>)}
          </select>
        </label>
        <button className="btn" onClick={() => { create(); setStep(0); if (named(match.track === 'B' ? 'B' : 'A')) setMsg(`${match.teams[match.track === 'B' ? 'B' : 'A'].name} and its players are carried over. Check the numbers against the new team sheet.`) }}>+ New match</button>
        <details className="menu">
          <summary className="btn ghost">Files ▾</summary>
          <div className="menupanel col gap">
            <label className="btn">Open match or backup file
              <input type="file" accept="application/json,.json" hidden onChange={e => e.target.files?.[0] && importFile(e.target.files[0])} />
            </label>
            <button className="btn" onClick={() => download(safeFileName(match.name) + '.json', JSON.stringify(match, null, 2), 'application/json')}>Save this match to a file</button>
            <button className="btn" onClick={() => download(safeFileName(match.name) + '.csv', toCsv(match), 'text/csv')}>Export to spreadsheet (CSV)</button>
            <button className="btn danger" onClick={() => { if (window.confirm(`Delete "${match.name}" and all its events from this browser? This can't be undone.`)) remove(match.id) }}>Delete this match</button>
          </div>
        </details>
      </div>

      {msg && <p className="note" role="status">{msg}</p>}

      <ol className="steps" aria-label="Setup steps">
        {STEPS.map((l, i) => (
          <li key={l}><button className={'step' + (i === step ? ' on' : i < step ? ' done' : '')} aria-current={i === step ? 'step' : undefined} onClick={() => setStep(i)}>
            <span className="stepnum">{i < step ? '✓' : i + 1}</span>{l}
          </button></li>
        ))}
      </ol>

      {step === 0 && (
        <section className="card col gap stepcard">
          <h2>Which match?</h2>
          <div className="row gap wrap">
            <label className="field grow">Match name<input value={match.name} onChange={e => update(m => ({ ...m, name: e.target.value }))} placeholder="e.g. Limerick v Galway" /></label>
            <label className="field">Date<input type="date" value={match.date} onChange={e => update(m => ({ ...m, date: e.target.value }))} /></label>
          </div>
          <div className="field">Match video
            <VideoChooser pickVideo={pickVideo} setLink={setLink}
              current={video ? (video.kind === 'youtube' ? '✓ YouTube video ready' : `✓ ${video.name} ready`) : match.videoName ? `Last used: ${match.videoName}. Choose it again to keep tagging.` : undefined} />
          </div>
          <div className="row end"><button className="btn primary" onClick={next}>Next: teams →</button></div>
        </section>
      )}

      {step === 1 && (
        <section className="card col gap stepcard">
          <h2>Who's playing?</h2>
          <div className="grid2">
            {(['A', 'B'] as TeamId[]).map(t => {
              const team = match.teams[t]
              return (
                <div key={t} className="row gap">
                  <label className="field grow">{t === 'A' ? 'Your team' : 'Opposition'}<input value={team.name} onChange={e => setTeam(t, { name: e.target.value, short: e.target.value.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || team.short })} /></label>
                  <label className="field short">Colour<input type="color" value={team.color} onChange={e => setTeam(t, { color: e.target.value })} /></label>
                </div>
              )
            })}
          </div>
          <div className="field">Which team are you tracking in full?
            <div className="choices">
              {([['A', match.teams.A.name, `${match.teams.B.name}: just score, wides, puckouts`], ['B', match.teams.B.name, `${match.teams.A.name}: just score, wides, puckouts`], ['both', 'Both teams', 'Every stat for every player']] as const).map(([id, l, sub]) => (
                <button key={id} className={'choice' + (match.track === id ? ' on' : '')} aria-pressed={match.track === id} onClick={() => track(id)}>
                  <strong>{l}</strong><span className="small">{sub}</span>
                </button>
              ))}
            </div>
            <span className="muted small">The score always counts for both teams.</span>
          </div>
          <div className="field">In the 1st half, as you look at the video, {match.teams.A.name} attack…
            <div className="seg" role="group" aria-label="Direction of play">
              <button className={!match.aRightFirst ? 'on' : ''} aria-pressed={!match.aRightFirst} onClick={() => update(m => ({ ...m, aRightFirst: false }))}>← the left goal</button>
              <button className={match.aRightFirst ? 'on' : ''} aria-pressed={match.aRightFirst} onClick={() => update(m => ({ ...m, aRightFirst: true }))}>the right goal →</button>
            </div>
            <span className="muted small">Used to work out shot distances. The teams swap at half time automatically.</span>
          </div>
          <details>
            <summary>Short names (used on the scoreboard)</summary>
            <div className="row gap" style={{ marginTop: 8 }}>
              {(['A', 'B'] as TeamId[]).map(t => <label key={t} className="field short">{match.teams[t].name}<input value={match.teams[t].short} maxLength={4} onChange={e => setTeam(t, { short: e.target.value.toUpperCase() })} /></label>)}
            </div>
          </details>
          <div className="row between"><button className="btn ghost" onClick={back}>← Back</button><button className="btn primary" onClick={next}>Next: players →</button></div>
        </section>
      )}

      {step === 2 && (
        <div className="col gap stepcard">
          <section className="card col gap">
            <h2>Players</h2>
            <p className="muted small">Add the names so you can call players by surname. Numbers work too, so you can skip this. Keep the fadas, as on the team sheet.</p>
          </section>
          <div className={shown.length > 1 ? 'grid2' : 'col gap'}>{shown.map(t => playerCard(t, false))}</div>
          {other && (
            <details className="card">
              <summary>{match.teams[other].name} names (optional, team level only)</summary>
              <p className="muted small">Call this team by name: “{match.teams[other].name} point”, “{match.teams[other].name} wide”, “{match.teams[other].name} puckout won”. If you add names, calling a player counts for the team too.</p>
              {playerCard(other, true)}
            </details>
          )}
          <div className="row between"><button className="btn ghost" onClick={back}>← Back</button><button className="btn primary" onClick={next}>Next →</button></div>
        </div>
      )}

      {step === 3 && (
        <div className="col gap stepcard">
          <section className="card col gap">
            <h2>Ready to tag</h2>
            <ul className="ready">
              <li className={video ? 'ok' : 'todo'}>{video ? '✓ Video chosen' : '○ No video yet'} {!video && <button className="btn small" onClick={() => setStep(0)}>Choose it</button>}</li>
              <li className="ok">✓ {match.track === 'both' ? 'Both teams in full' : `${match.teams[match.track].name} in full`}</li>
              <li className={shown.every(t => named(t)) ? 'ok' : 'todo'}>{shown.every(t => named(t)) ? '✓' : '○'} {shown.map(t => `${named(t)} player names for ${match.teams[t].name}`).join(', ')}</li>
            </ul>
            <h3>How to call it</h3>
            <p>Say <strong>who</strong>, then <strong>what</strong>, then tap <strong>where</strong> on the pitch.</p>
            <div className="chips">
              {['Gillane point', 'number 9 wide', 'Quaid puckout lost', 'Lynch turnover', 'Byrnes point free', `${match.teams[other ?? 'B'].name} point`].map(x => <span key={x} className="chip">“{x}”</span>)}
            </div>
            <p className="muted small">The first time, mark the throw-in on the Tag screen so times show the match clock.</p>
            <div className="row gap"><button className="btn primary big" onClick={go}>Start tagging →</button></div>
          </section>
          <details className="card">
            <summary>Extra settings: words it mishears, Claude call reader, calling tips</summary>
            <div className="col gap" style={{ marginTop: 12 }}>
              <h3>Words it keeps mishearing</h3>
              <p className="muted small">Teach it once and it remembers for every match. You can also do this from Review when a call comes out wrong.</p>
              <TaughtWords taught={taught} setTaught={setTaught} />
              <ClaudeSettingsCard s={claude} set={setClaude} />
              <h3>Calling tips</h3>
              <p className="muted small">Small slips are fine: it matches names and call words that sound alike (“gill on” → Gillane, “pint” → point, “pocket” → puckout). It knows how Irish names come back from the mic (Gearóid as “Garrett”, Tadhg as “Tiger”, Ó hAilpín as “Halpin”), and a first name works on its own if no teammate shares it. It also listens to the mic's other guesses and picks the one that makes sense. Shots can add where from: “free”, “65”, “sideline”, “penalty”. Puckouts: “won” or “lost”. Say “scratch that” to remove the last tag. Defence: “hook”, “block”, “tackle”, “turnover”, “turnover lost”.</p>
            </div>
          </details>
        </div>
      )}
    </div>
  )
}
