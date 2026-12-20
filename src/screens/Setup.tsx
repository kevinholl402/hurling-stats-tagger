import { useState } from 'react'
import type { VideoSource } from '../lib/video'
import VideoChooser from '../components/VideoChooser'
import TaughtWords from '../components/TaughtWords'
import ClaudeSettingsCard from '../components/ClaudeSettingsCard'
import type { ClaudeSettings } from '../lib/claude'
import type { Taught } from '../lib/parse'
import type { Match, TeamId } from '../lib/types'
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

/** Reads lines like "1 Darach Fahy" or "14. A. Gillane" into players. */
export function parseSheet(text: string): { num: number; name: string }[] {
  const out: { num: number; name: string }[] = []
  for (const line of text.split(/\r?\n/)) {
    const m = line.trim().match(/^#?(\d{1,2})[\s.:)\-–]+(.+)$/)
    if (m) out.push({ num: Number(m[1]), name: m[2].trim() })
  }
  return out
}

export default function Setup({ match, matches, update, video, pickVideo, setLink, taught, setTaught, claude, setClaude, select, create, restore, remove, go }: Props) {
  const [paste, setPaste] = useState<Record<TeamId, string>>({ A: '', B: '' })
  const [msg, setMsg] = useState('')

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
    const rows = parseSheet(paste[t])
    if (!rows.length) { setMsg('No lines like "1 Darach Fahy" found in that text.'); return }
    update(m => {
      const byNum = new Map(m.teams[t].players.map(p => [p.num, p]))
      for (const r of rows) byNum.set(r.num, { num: r.num, name: r.name })
      const players = [...byNum.values()].sort((a, b) => a.num - b.num)
      return { ...m, teams: { ...m.teams, [t]: { ...m.teams[t], players } } }
    })
    setPaste(p => ({ ...p, [t]: '' }))
    setMsg(`Added ${rows.length} players to ${match.teams[t].name}.`)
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

  return (
    <div className="setup">
      <section className="card row wrap gap">
        <label className="field grow">Match
          <select value={match.id} onChange={e => select(e.target.value)}>
            {matches.map(m => <option key={m.id} value={m.id}>{m.name} · {m.date}</option>)}
          </select>
        </label>
        <button className="btn" onClick={create}>+ New match</button>
        <label className="btn">Open match or backup file
          <input type="file" accept="application/json,.json" hidden onChange={e => e.target.files?.[0] && importFile(e.target.files[0])} />
        </label>
        <button className="btn" onClick={() => download(safeFileName(match.name) + '.json', JSON.stringify(match, null, 2), 'application/json')}>Save match file</button>
        <button className="btn" onClick={() => download(safeFileName(match.name) + '.csv', toCsv(match), 'text/csv')}>Export to spreadsheet (CSV)</button>
        <button className="btn danger" onClick={() => { if (window.confirm(`Delete "${match.name}" and all its events from this browser? This can't be undone.`)) remove(match.id) }}>Delete match</button>
      </section>

      {msg && <p className="note" role="status">{msg}</p>}

      <section className="card grid2">
        <div className="col gap">
          <label className="field">Match name<input value={match.name} onChange={e => update(m => ({ ...m, name: e.target.value }))} /></label>
          <label className="field">Date<input type="date" value={match.date} onChange={e => update(m => ({ ...m, date: e.target.value }))} /></label>
          <div className="field">Video
            <VideoChooser pickVideo={pickVideo} setLink={setLink}
              current={video ? (video.kind === 'youtube' ? `Using YouTube: ${match.videoUrl}` : `Using ${video.name}`) : match.videoName ? `Last used: ${match.videoName} (choose it again to keep tagging)` : 'No video chosen'} />
          </div>
        </div>
        <div className="col gap">
          <div className="field">What are you tracking?
            <div className="choices">
              {([['A', `${match.teams.A.name} in full`, `${match.teams.B.name}: score, wides, puckouts`], ['B', `${match.teams.B.name} in full`, `${match.teams.A.name}: score, wides, puckouts`], ['both', 'Both teams in full', 'Every stat for every player']] as const).map(([id, l, sub]) => (
                <button key={id} className={'choice' + (match.track === id ? ' on' : '')} aria-pressed={match.track === id} onClick={() => track(id)}>
                  <strong>{l}</strong><span className="small">{sub}</span>
                </button>
              ))}
            </div>
            <span className="muted small">The score always counts for both teams.</span>
          </div>
          <label className="check"><input type="checkbox" checked={match.aRightFirst} onChange={e => update(m => ({ ...m, aRightFirst: e.target.checked }))} />
            {match.teams.A.name} attack the right-hand goal (as you see it on the video) in the 1st half</label>
        </div>
      </section>

      <div className="grid2">
        {(['A', 'B'] as TeamId[]).map(t => {
          const team = match.teams[t]
          const full = match.track === 'both' || match.track === t
          return (
            <section key={t} className="card col gap">
              <div className="row gap wrap">
                <label className="field grow">Team name<input value={team.name} onChange={e => setTeam(t, { name: e.target.value })} /></label>
                <label className="field short">Short<input value={team.short} maxLength={4} onChange={e => setTeam(t, { short: e.target.value.toUpperCase() })} /></label>
                <label className="field short">Colour<input type="color" value={team.color} onChange={e => setTeam(t, { color: e.target.value })} /></label>
              </div>
              {!full && <p className="flagtext small">Team level only: say “{team.name} point”, “{team.name} wide” or “{team.name} puckout won”.</p>}
              <div className="players">
                {team.players.map(p => (
                  <label key={p.num} className="player">
                    <span className="num">{p.num}</span>
                    <input value={p.name} placeholder={full ? 'Name' : '(optional)'} aria-label={`${team.name} number ${p.num} name`} onChange={e => setPlayer(t, p.num, e.target.value)} />
                  </label>
                ))}
              </div>
              <div className="row gap wrap">
                <button className="btn small" onClick={() => addSub(t)}>+ Add a sub</button>
              </div>
              <details>
                <summary>Paste a team sheet</summary>
                <textarea rows={5} value={paste[t]} placeholder={'1 Darach Fahy\n2 ...\n14 Aaron Gillane'} onChange={e => setPaste(p => ({ ...p, [t]: e.target.value }))} />
                <button className="btn small" onClick={() => applyPaste(t)}>Use these names</button>
              </details>
            </section>
          )
        })}
      </div>

      <section className="card">
        <h3>How to call it</h3>
        <p className="muted">Say the player, then what happened, then tap where it happened. Names or numbers both work: “Gillane point”, “number 9 wide”, “Fahy puckout lost”, “Lynch turnover”, “Byrnes point free”, “English hook”. For the other team when it's team level only: “{match.teams.B.name} point”.</p>
        <p className="muted">Small slips are fine: it matches names and call words that sound alike (“gill on” → Gillane, “pint” → point, “pocket” → puckout). It knows how Irish names come back from the mic (Gearóid as “Garrett”, Tadhg as “Tiger”, Ó hAilpín as “Halpin”), and a first name works on its own if no teammate shares it. Enter names with their fadas, as on the team sheet. It also listens to the mic's other guesses and picks the one that makes sense.</p>
        <h3>Words it keeps mishearing</h3>
        <p className="muted small">Teach it once and it remembers for every match. You can also do this from Review when a call came out wrong.</p>
        <TaughtWords taught={taught} setTaught={setTaught} />
      </section>

      <ClaudeSettingsCard s={claude} set={setClaude} />
      <button className="btn primary" style={{ alignSelf: 'flex-start' }} onClick={go}>Go to tagging</button>
    </div>
  )
}
