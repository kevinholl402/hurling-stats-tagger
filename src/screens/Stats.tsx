import { useState } from 'react'
import Pitch from '../components/Pitch'
import FlowChart from '../components/FlowChart'
import { matchFlow } from '../lib/flow'
import type { Match, TeamId } from '../lib/types'
import { isShot, LENGTHS, matchTime, playerRows, teamStats, toCsv, ZONES } from '../lib/stats'
import type { TeamStats } from '../lib/stats'
import { attackLabels, download, eventDot, normaliseForMap, playerName, safeFileName } from '../lib/view'

type Tab = 'team' | 'flow' | 'players' | 'shots' | 'puckouts'

export default function Stats({ match, report }: { match: Match; report: () => void }) {
  const [tab, setTab] = useState<Tab>('team')
  const [half, setHalf] = useState<0 | 1 | 2>(0)
  const [mapTeam, setMapTeam] = useState<TeamId | 'both'>('both')

  const events = match.events.filter(e => half === 0 || e.half === half)
  const A = teamStats(match, events, 'A'), B = teamStats(match, events, 'B')
  const ca = match.teams.A.color, cb = match.teams.B.color
  const flagged = events.filter(e => e.flags.length).length

  type Row = [string, (s: TeamStats) => number, (s: TeamStats) => string, boolean]
  const pct = (n: number | null) => (n === null ? '–' : n + '%')
  const rows: Row[] = [
    ['Total score', s => s.total, s => `${s.score} (${s.total})`, true],
    ['Shots', s => s.shots, s => String(s.shots), false],
    ['Scores from play', s => s.fromPlay, s => String(s.fromPlay), true],
    ['Scores from frees, 65s and sidelines', s => s.fromDead, s => String(s.fromDead), true],
    ['Shot success', s => s.success ?? 0, s => pct(s.success), false],
    ['Wides', s => s.wides, s => String(s.wides), true],
    ['Own puckouts won', s => s.puckoutsWon, s => `${s.puckoutsWon}/${s.puckouts}`, true],
    ['Turnovers won', s => s.turnoversWon, s => String(s.turnoversWon), false],
    ['Turnovers lost', s => s.turnoversLost, s => String(s.turnoversLost), false],
    ['Hooks, blocks and tackles', s => s.hooks + s.blocks + s.tackles, s => String(s.hooks + s.blocks + s.tackles), false],
    ['Frees won', s => s.freesWon, s => String(s.freesWon), false],
    ['Frees conceded', s => s.freesConceded, s => String(s.freesConceded), false],
    ...(A.saves + B.saves ? [['Saves by the keeper', s => s.saves, s => String(s.saves), false] as Row] : []),
    ...(A.cards || B.cards ? [['Cards', s => s.cards.replace(/\D/g, '').split('').reduce((n, d) => n + Number(d), 0), s => s.cards || '0', false] as Row] : []),
  ]

  const players = playerRows(match, events)
  // Only take up room for these when there are some.
  const anySaves = players.some(p => p.saves), anyCards = players.some(p => p.cards)
  const flow = matchFlow(match)
  const pts = (n: number) => `${n} point${n === 1 ? '' : 's'}`
  const labels = attackLabels(match, 1)
  const mapEvents = events.map(e => normaliseForMap(match, e))
  const shotDots = mapEvents.filter(e => isShot(e) && (mapTeam === 'both' || e.team === mapTeam)).map(e => eventDot(match, { ...e, flags: [] }, { shapes: true })).filter(d => d !== null)
  const puckDots = mapEvents.filter(e => e.action === 'Puckout' && (mapTeam === 'both' || e.team === mapTeam)).map(e => eventDot(match, { ...e, flags: [] }, { shapes: true })).filter(d => d !== null)

  return (
    <div className="stats">
      <div className="row gap wrap center">
        <div className="seg" role="group" aria-label="Stats view">
          {([['team', 'Team'], ['flow', 'Match flow'], ['players', 'Players'], ['shots', 'Shot map'], ['puckouts', 'Puckouts']] as [Tab, string][]).map(([id, l]) => (
            <button key={id} className={tab === id ? 'on' : ''} aria-pressed={tab === id} onClick={() => setTab(id)}>{l}</button>
          ))}
        </div>
        {tab !== 'flow' && <div className="seg" role="group" aria-label="Half">
          {([[0, 'Full match'], [1, '1st half'], [2, '2nd half']] as [0 | 1 | 2, string][]).map(([h, l]) => (
            <button key={h} className={half === h ? 'on' : ''} aria-pressed={half === h} onClick={() => setHalf(h)}>{l}</button>
          ))}
        </div>}
        <button className="btn primary push" onClick={report}>Match report (print or PDF)</button>
        <button className="btn" onClick={() => download(safeFileName(match.name) + '.csv', toCsv(match), 'text/csv')}>Export to spreadsheet (CSV)</button>
      </div>
      {flagged > 0 && <p className="flagtext">{flagged} event{flagged === 1 ? '' : 's'} still to check in Review. These numbers may change.</p>}

      {tab === 'team' && (
        <div className="grid2">
          <section className="card col gap">
            <div className="row between bold"><span style={{ color: ca }}>{match.teams.A.name}</span><span style={{ color: cb }}>{match.teams.B.name}</span></div>
            {rows.map(([label, num, text, limited]) => {
              const okA = limited || A.tracked, okB = limited || B.tracked
              const a = okA ? num(A) : 0, b = okB ? num(B) : 0, tot = a + b
              return (
                <div key={label} className="cmp">
                  <div className="row between"><strong>{okA ? text(A) : '–'}</strong><span className="muted small">{label}</span><strong>{okB ? text(B) : '–'}</strong></div>
                  <div className="bar"><span style={{ width: `${tot ? (a / tot) * 50 : 0}%`, background: ca }} /><span className="grow" /><span style={{ width: `${tot ? (b / tot) * 50 : 0}%`, background: cb }} /></div>
                </div>
              )
            })}
            <p className="small muted">A dash means that stat isn't collected for a team tracked at team level only.</p>
          </section>
          <section className="card col gap">
            <h3>Where the shots came from</h3>
            <table className="table">
              <thead><tr><th className="left">Distance from goal</th><th style={{ color: ca }}>{match.teams.A.short} scored / shots</th><th style={{ color: cb }}>{match.teams.B.short} scored / shots</th></tr></thead>
              <tbody>{ZONES.map((z, i) => <tr key={z}><td className="left">{z}</td><td>{A.zones[i].scores} / {A.zones[i].shots}</td><td>{B.zones[i].scores} / {B.zones[i].shots}</td></tr>)}</tbody>
            </table>
            <p className="small muted">Worked out from where you tapped. Shots with no tap aren't counted here.</p>
          </section>
        </div>
      )}

      {tab === 'flow' && (flow.scores.length === 0 ? <p className="card muted">No scores tagged yet.</p> : (
        <>
          <section className="card col gap">
            <h3>Running score (goals count as 3)</h3>
            <FlowChart match={match} flow={flow} />
            <p className="small muted">Minutes of each half along the bottom. Dots are goals.{match.throwIn?.[1] === undefined || (flow.end > flow.halfAt && match.throwIn?.[2] === undefined) ? ' A half with no throw-in marked is timed from its first tag.' : ''}</p>
          </section>
          <div className="totals flowtiles">
            <div className="tile"><span className="small muted">Biggest lead</span><strong>{flow.biggestLead ? `${match.teams[flow.biggestLead.team].name}, ${pts(flow.biggestLead.by)}` : '–'}</strong></div>
            <div className="tile"><span className="small muted">Best run without reply</span><strong>{flow.bestRun ? `${match.teams[flow.bestRun.team].name}, ${pts(flow.bestRun.points)} in ${flow.bestRun.scores} score${flow.bestRun.scores === 1 ? '' : 's'}` : '–'}</strong></div>
            <div className="tile"><span className="small muted">Times the lead changed hands</span><strong>{flow.leadChanges}</strong></div>
          </div>
          <div className="grid2">
            <section className="card col gap">
              <h3>Points by spell</h3>
              <table className="table">
                <thead><tr><th className="left">Spell</th><th>{match.teams.A.short}</th><th>{match.teams.B.short}</th></tr></thead>
                <tbody>{flow.spells.map(s => <tr key={s.half + s.label}><td className="left">{s.half === 1 ? '1st' : '2nd'} half, {s.label}</td><td className={s.a > s.b ? 'bold' : ''}>{s.a}</td><td className={s.b > s.a ? 'bold' : ''}>{s.b}</td></tr>)}</tbody>
              </table>
            </section>
            <section className="card col gap">
              <h3>Every score</h3>
              <div className="scorelist">
                <table className="table">
                  <thead><tr><th className="left">Time</th><th className="left">Scorer</th><th className="left">Score</th><th>{match.teams.A.short} – {match.teams.B.short}</th></tr></thead>
                  <tbody>{flow.scores.map(s => <tr key={s.e.id}><td className="left">{s.e.half === 1 ? '1st' : '2nd'} {matchTime(match, s.e.half, s.e.t)}</td><td className="left"><span className="swatch inline" style={{ background: match.teams[s.team].color }} />{playerName(match, s.team, s.e.num)}</td><td className="left">{s.e.action}{s.e.detail && s.e.detail !== 'Play' ? ` (${s.e.detail})` : ''}</td><td>{s.a} – {s.b}</td></tr>)}</tbody>
                </table>
              </div>
            </section>
          </div>
        </>
      ))}

      {tab === 'players' && (
        <section className="card scrollx">
          {players.length === 0 ? <p className="muted">No player events yet.</p> : (
            <table className="table">
              <thead><tr><th className="left">Player</th><th>Score</th><th>Shots</th><th>Success</th><th>Wides</th><th>Turnovers won</th><th>Turnovers lost</th><th>Hooks</th><th>Blocks</th><th>Tackles</th><th>Frees won</th><th>Frees conceded</th>{anySaves && <th>Saves</th>}{anyCards && <th>Cards</th>}</tr></thead>
              <tbody>{players.map(r => (
                <tr key={r.team + r.num}>
                  <td className="left"><span style={{ color: match.teams[r.team].color }} className="bold">{match.teams[r.team].short} {r.num}</span> {r.name}</td>
                  <td className="bold">{r.score}</td><td>{r.shots}</td><td>{r.success}</td><td>{r.wides}</td><td>{r.turnoversWon}</td><td>{r.turnoversLost}</td><td>{r.hooks}</td><td>{r.blocks}</td><td>{r.tackles}</td><td>{r.freesWon}</td><td>{r.freesConceded}</td>{anySaves && <td>{r.saves}</td>}{anyCards && <td>{r.cards || '–'}</td>}
                </tr>
              ))}</tbody>
            </table>
          )}
          <p className="small muted">Score is goals-points, with points from frees, 65s and sidelines in brackets. Success is scores divided by shots.</p>
        </section>
      )}

      {(tab === 'shots' || tab === 'puckouts') && (
        <div className="mapview">
          <div className="grow minw0">
            <Pitch dots={tab === 'shots' ? shotDots : puckDots} leftLabel={labels.left} rightLabel={labels.right} />
            <p className="small muted">Both halves are drawn as if the teams played the 1st-half way round, so all shots at one goal are one team's.</p>
          </div>
          <div className="col gap legend">
            <div className="seg vertical" role="group" aria-label="Team">
              {([['both', 'Both teams'], ['A', match.teams.A.name], ['B', match.teams.B.name]] as [TeamId | 'both', string][]).map(([id, l]) => (
                <button key={id} className={mapTeam === id ? 'on' : ''} aria-pressed={mapTeam === id} onClick={() => setMapTeam(id)}>{l}</button>
              ))}
            </div>
            {tab === 'shots' ? (
              <div className="card col gap small">
                <span><i className="lg dot" /> Score</span>
                <span><i className="lg ring" /> Wide</span>
                <span><i className="lg square" /> Saved, short or post</span>
                <span className="muted">Colour shows the team.</span>
              </div>
            ) : (
              <>
                {(['A', 'B'] as TeamId[]).map(t => {
                  const s = t === 'A' ? A : B
                  return (
                    <div key={t} className="card col gap small">
                      <div className="row between"><strong style={{ color: match.teams[t].color }}>{match.teams[t].name} puckouts</strong><strong>{s.puckouts ? Math.round((s.puckoutsWon / s.puckouts) * 100) + '%' : '–'}</strong></div>
                      <span className="muted">Won {s.puckoutsWon} of {s.puckouts}</span>
                      {LENGTHS.map((l, i) => <div key={l} className="row between"><span>{l}</span><span>{s.lengths[i].won} of {s.lengths[i].total}</span></div>)}
                    </div>
                  )
                })}
                <p className="small muted">Filled dot: won. Ring: lost.</p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
