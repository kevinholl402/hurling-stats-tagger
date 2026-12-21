import { useMemo, useState } from 'react'
import Pitch from '../components/Pitch'
import type { Match } from '../lib/types'
import { isScore, LENGTHS, ZONES } from '../lib/stats'
import { matchLine, ourTeam, seasonCsv, seasonPlayers, seasonShots, seasonTotals } from '../lib/season'
import { fold } from '../lib/irish'
import { download, safeFileName } from '../lib/view'

/** Totals across several matches for the team you track. */
export default function Season({ matches, open }: { matches: Match[]; open: (id: string) => void }) {
  const tagged = matches.filter(m => m.events.length > 0)
  // The team you follow: the tracked team's name, most common first.
  const teams = useMemo(() => {
    const count = new Map<string, { name: string; n: number }>()
    for (const m of tagged) {
      const name = m.teams[ourTeam(m)].name.trim() || 'Our team'
      const k = fold(name)
      count.set(k, { name, n: (count.get(k)?.n ?? 0) + 1 })
    }
    return [...count.entries()].sort((a, b) => b[1].n - a[1].n)
  }, [tagged])
  const [teamKey, setTeamKey] = useState<string>('')
  const team = teams.find(([k]) => k === teamKey)?.[0] ?? teams[0]?.[0] ?? ''
  const teamName = teams.find(([k]) => k === team)?.[1].name ?? ''
  const forTeam = tagged.filter(m => fold(m.teams[ourTeam(m)].name.trim() || 'Our team') === team).sort((a, b) => a.date.localeCompare(b.date))
  const [left, setLeft] = useState<Set<string>>(new Set())
  const chosen = forTeam.filter(m => !left.has(m.id))

  if (!tagged.length) {
    return <div className="card"><h2>Season</h2><p className="muted">Tag a match first. Every tagged match is added up here: results, player totals across games and a season shot map.</p></div>
  }

  const t = seasonTotals(chosen)
  const players = seasonPlayers(chosen)
  const shots = seasonShots(chosen)
  const color = '#ffd166' // one bright colour that shows on the green pitch whatever the team colours
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) + '%' : '–')
  const dots = shots.map(e => ({ id: e.match.id + e.id, x: e.x, y: e.y, color, shape: (isScore(e) ? 'dot' : e.action === 'Wide' ? 'ring' : 'square') as 'dot' | 'ring' | 'square', label: `${e.match.teams[ourTeam(e.match)].short} v ${e.match.teams[ourTeam(e.match) === 'A' ? 'B' : 'A'].name}` }))

  const tiles: [string, string][] = [
    ['Played', `${t.played}  (W${t.won} D${t.drawn} L${t.lost})`],
    ['Average score', `${t.scoredAvg.toFixed(1)} for, ${t.concededAvg.toFixed(1)} against`],
    ['Shot success', `${pct(t.scores, t.shots)}  (${t.scores}/${t.shots})`],
    ['Wides per game', t.played ? (t.wides / t.played).toFixed(1) : '–'],
    ['Own puckouts won', `${pct(t.puckoutsWon, t.puckouts)}  (${t.puckoutsWon}/${t.puckouts})`],
    ['Turnovers won / lost', `${t.turnoversWon} / ${t.turnoversLost}`],
  ]

  return (
    <div className="col gap season">
      <div className="row gap wrap center">
        <h2 style={{ margin: 0 }}>Season: {teamName}</h2>
        {teams.length > 1 && (
          <label className="field">Team
            <select value={team} onChange={e => { setTeamKey(e.target.value); setLeft(new Set()) }}>
              {teams.map(([k, v]) => <option key={k} value={k}>{v.name} ({v.n} match{v.n === 1 ? '' : 'es'})</option>)}
            </select>
          </label>
        )}
        <button className="btn push" onClick={() => download(safeFileName(teamName + ' season') + '.csv', seasonCsv(players), 'text/csv')} disabled={!players.length}>Export players to spreadsheet (CSV)</button>
      </div>

      <section className="card col gap">
        <h3 style={{ margin: 0 }}>Matches ({chosen.length} of {forTeam.length} included)</h3>
        <div className="scrollx">
          <table className="table">
            <thead><tr><th /><th className="left">Date</th><th className="left">Opponent</th><th>Result</th><th>Score</th><th>Shot success</th><th>Wides</th><th>Puckouts won</th><th>Turnovers ±</th><th /></tr></thead>
            <tbody>{forTeam.map(m => {
              const l = matchLine(m)
              const on = !left.has(m.id)
              return (
                <tr key={m.id} className={on ? '' : 'off'}>
                  <td><input type="checkbox" aria-label={`Include ${m.name}`} checked={on} onChange={() => setLeft(s => { const n = new Set(s); if (on) n.add(m.id); else n.delete(m.id); return n })} /></td>
                  <td className="left">{new Date(m.date).toLocaleDateString('en-IE', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                  <td className="left">{l.opponent}{l.unchecked ? <span className="flagtext small"> · {l.unchecked} to check</span> : null}</td>
                  <td><strong className={'res ' + l.result}>{l.result}</strong></td>
                  <td>{l.us} – {l.them}</td>
                  <td>{pct(l.scores, l.shots)}</td>
                  <td>{l.wides}</td>
                  <td>{pct(l.puckoutsWon, l.puckouts)}</td>
                  <td>{l.turnoversWon - l.turnoversLost >= 0 ? '+' : ''}{l.turnoversWon - l.turnoversLost}</td>
                  <td><button className="btn small ghost" onClick={() => open(m.id)}>Open</button></td>
                </tr>
              )
            })}</tbody>
          </table>
        </div>
        <p className="small muted">Untick a match to leave it out of the totals.</p>
      </section>

      <div className="totals">
        {tiles.map(([l, v]) => <div key={l} className="tile"><span className="small muted">{l}</span><strong>{v}</strong></div>)}
      </div>

      <section className="card scrollx">
        <h3>Players</h3>
        {players.length === 0 ? <p className="muted">No player events in these matches.</p> : (
          <table className="table">
            <thead><tr><th className="left">Player</th><th>Games</th><th>Score</th><th>Total</th><th>Per game</th><th>Shots</th><th>Success</th><th>Wides</th><th>T/O won</th><th>T/O lost</th><th>Hooks</th><th>Blocks</th><th>Tackles</th><th>Frees won</th><th>Frees conc.</th></tr></thead>
            <tbody>{players.map(p => {
              const total = p.goals * 3 + p.points
              return (
                <tr key={p.key}>
                  <td className="left">{p.name}</td><td>{p.games}</td>
                  <td><strong>{p.goals}-{p.points}</strong>{p.deadPoints ? <span className="muted small"> ({p.deadPoints}f)</span> : null}</td>
                  <td>{total}</td><td>{(total / p.games).toFixed(1)}</td><td>{p.shots}</td><td>{pct(p.scores, p.shots)}</td><td>{p.wides}</td>
                  <td>{p.turnoversWon}</td><td>{p.turnoversLost}</td><td>{p.hooks}</td><td>{p.blocks}</td><td>{p.tackles}</td><td>{p.freesWon}</td><td>{p.freesConceded}</td>
                </tr>
              )
            })}</tbody>
          </table>
        )}
        <p className="small muted">Players are matched between games by name, so enter names the same way each time. Players with no name are listed by number.</p>
      </section>

      <div className="grid2">
        <section className="card col gap">
          <h3 style={{ margin: 0 }}>Season shot map</h3>
          <Pitch dots={dots} leftLabel="" rightLabel={`${teamName} attack ▸`} />
          <p className="small muted">Every match turned so {teamName} attack the right-hand goal. Dot: score. Ring: wide. Square: saved, short or post.</p>
        </section>
        <section className="card col gap">
          <h3 style={{ margin: 0 }}>Shots by distance</h3>
          <table className="table">
            <thead><tr><th className="left">From</th><th>Scored / shots</th><th>Success</th></tr></thead>
            <tbody>{ZONES.map((z, i) => <tr key={z}><td className="left">{z}</td><td>{t.zones[i].scores} / {t.zones[i].shots}</td><td>{pct(t.zones[i].scores, t.zones[i].shots)}</td></tr>)}</tbody>
          </table>
          <h3 style={{ margin: 0 }}>Own puckouts</h3>
          <table className="table">
            <thead><tr><th className="left">Length</th><th>Won / taken</th><th>Won</th></tr></thead>
            <tbody>{LENGTHS.map((l, i) => <tr key={l}><td className="left">{l}</td><td>{t.lengths[i].won} / {t.lengths[i].total}</td><td>{pct(t.lengths[i].won, t.lengths[i].total)}</td></tr>)}</tbody>
          </table>
        </section>
      </div>
    </div>
  )
}
