import Pitch from '../components/Pitch'
import FlowChart from '../components/FlowChart'
import { matchFlow } from '../lib/flow'
import type { Match, TeamId } from '../lib/types'
import { isShot, LENGTHS, playerRows, teamStats, ZONES } from '../lib/stats'
import type { TeamStats } from '../lib/stats'
import { attackLabels, eventDot, normaliseForMap } from '../lib/view'

/** One-page match report for the manager: print it or save it as a PDF. */
export default function Report({ match, back }: { match: Match; back: () => void }) {
  const ev = match.events
  const T = (t: TeamId, half?: 1 | 2) => teamStats(match, half ? ev.filter(e => e.half === half) : ev, t)
  const A = T('A'), B = T('B'), A1 = T('A', 1), B1 = T('B', 1)
  const tA = match.teams.A, tB = match.teams.B
  const flagged = ev.filter(e => e.flags.length).length
  const players = playerRows(match, ev)
  const anySaves = players.some(p => p.saves), anyCards = players.some(p => p.cards)
  const flow = matchFlow(match)
  const scorers = players.filter(p => p.score !== '0-0')
  const pct = (n: number | null) => (n === null ? '–' : n + '%')
  const puck = (s: TeamStats) => (s.puckouts ? `${s.puckoutsWon}/${s.puckouts} (${Math.round((s.puckoutsWon / s.puckouts) * 100)}%)` : '–')
  const dash = (ok: boolean, v: string | number) => (ok ? String(v) : '–')

  const rows: [string, string, string][] = [
    ['Half time', A1.score, B1.score],
    ['Shots', dash(A.tracked, A.shots), dash(B.tracked, B.shots)],
    ['Shot success', dash(A.tracked, pct(A.success)), dash(B.tracked, pct(B.success))],
    ['Scores from play', dash(A.tracked, A.fromPlay), dash(B.tracked, B.fromPlay)],
    ['Scores from frees, 65s, sidelines', dash(A.tracked, A.fromDead), dash(B.tracked, B.fromDead)],
    ['Wides', String(A.wides), String(B.wides)],
    ['Own puckouts won', puck(A), puck(B)],
    ['Turnovers won / lost', dash(A.tracked, `${A.turnoversWon} / ${A.turnoversLost}`), dash(B.tracked, `${B.turnoversWon} / ${B.turnoversLost}`)],
    ['Hooks, blocks, tackles', dash(A.tracked, `${A.hooks}, ${A.blocks}, ${A.tackles}`), dash(B.tracked, `${B.hooks}, ${B.blocks}, ${B.tackles}`)],
    ['Frees won / conceded', dash(A.tracked, `${A.freesWon} / ${A.freesConceded}`), dash(B.tracked, `${B.freesWon} / ${B.freesConceded}`)],
  ]

  if (A.saves || B.saves) rows.push(['Saves by the keeper', dash(A.tracked, A.saves), dash(B.tracked, B.saves)])
  if (A.cards || B.cards) rows.push(['Cards', dash(A.tracked, A.cards || '0'), dash(B.tracked, B.cards || '0')])

  // A few plain-English points for the manager, from the numbers alone.
  const notes: string[] = []
  for (const [t, s, o] of [['A', A, B], ['B', B, A]] as [TeamId, TeamStats, TeamStats][]) {
    if (!s.tracked) continue
    const name = match.teams[t].name
    if (s.shots) notes.push(`${name} scored ${s.scores} of ${s.shots} shots (${s.success}%), with ${s.wides} wide${s.wides === 1 ? '' : 's'}.`)
    if (s.puckouts) notes.push(`${name} won ${s.puckoutsWon} of ${s.puckouts} own puckouts. Best: ${bestLength(s)}.`)
    const net = s.turnoversWon - s.turnoversLost
    if (s.turnoversWon || s.turnoversLost) notes.push(`${name} turnovers: ${s.turnoversWon} won, ${s.turnoversLost} lost (${net >= 0 ? '+' : ''}${net}).`)
    const inside = s.zones[0].shots + s.zones[1].shots
    if (s.shots >= 5) notes.push(`${Math.round((inside / s.shots) * 100)}% of ${name} shots came from inside 45m (${o.tracked ? `${match.teams[t === 'A' ? 'B' : 'A'].name}: ${o.shots ? Math.round(((o.zones[0].shots + o.zones[1].shots) / o.shots) * 100) : 0}%` : 'opposition not tracked'}).`)
  }
  const top = scorers[0]
  if (top) notes.unshift(`Top scorer: ${top.name} (${match.teams[top.team].short}) ${top.score}.`)

  if (flow.bestRun && flow.bestRun.scores >= 3) notes.push(`Best run: ${match.teams[flow.bestRun.team].name} with ${flow.bestRun.points} points without reply.`)
  if (flow.leadChanges) notes.push(`The lead changed hands ${flow.leadChanges === 1 ? 'once' : `${flow.leadChanges} times`}.`)

  const labels = attackLabels(match, 1)
  const mapped = ev.map(e => normaliseForMap(match, e))
  const shotDots = mapped.filter(isShot).map(e => eventDot(match, { ...e, flags: [] }, { shapes: true })).filter(d => d !== null)
  const puckDots = mapped.filter(e => e.action === 'Puckout').map(e => eventDot(match, { ...e, flags: [] }, { shapes: true })).filter(d => d !== null)

  return (
    <div className="report-wrap">
      <div className="row gap noprint">
        <button className="btn" onClick={back}>← Back to stats</button>
        <button className="btn primary" onClick={() => window.print()}>Print or save as PDF</button>
        <span className="muted small">In the print window, choose “Save as PDF” to send it on.</span>
      </div>
      <article className="report">
        <header className="rp-head">
          <div>
            <h1>{match.name}</h1>
            <span className="rp-muted">{new Date(match.date).toLocaleDateString('en-IE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
          </div>
          <div className="rp-score">
            <span style={{ color: tA.color }}>{tA.name}</span>
            <strong>{A.score} ({A.total})</strong>
            <span className="rp-muted">–</span>
            <strong>{B.score} ({B.total})</strong>
            <span style={{ color: tB.color }}>{tB.name}</span>
          </div>
        </header>
        {flagged > 0 && <p className="rp-warn">{flagged} tag{flagged === 1 ? ' is' : 's are'} still to be checked, so some numbers may change.</p>}

        <div className="rp-grid">
          <section>
            <h2>Team stats</h2>
            <table className="rp-table">
              <thead><tr><th /><th style={{ color: tA.color }}>{tA.short}</th><th style={{ color: tB.color }}>{tB.short}</th></tr></thead>
              <tbody>{rows.map(([l, a, b]) => <tr key={l}><td>{l}</td><td>{a}</td><td>{b}</td></tr>)}</tbody>
            </table>
            {(!A.tracked || !B.tracked) && <p className="rp-muted small">– not collected for the team tracked at team level.</p>}
          </section>
          <section>
            <h2>Key points</h2>
            {notes.length ? <ul className="rp-notes">{notes.map(n => <li key={n}>{n}</li>)}</ul> : <p className="rp-muted">Not enough tagged yet.</p>}
            <h2>Shots by distance (scored / shots)</h2>
            <table className="rp-table">
              <thead><tr><th /><th style={{ color: tA.color }}>{tA.short}</th><th style={{ color: tB.color }}>{tB.short}</th></tr></thead>
              <tbody>{ZONES.map((z, i) => <tr key={z}><td>{z}</td><td>{A.zones[i].scores} / {A.zones[i].shots}</td><td>{B.zones[i].scores} / {B.zones[i].shots}</td></tr>)}</tbody>
            </table>
          </section>
        </div>

        <div className="rp-grid">
          <section>
            <h2>Shot map</h2>
            <Pitch dots={shotDots} leftLabel={labels.left} rightLabel={labels.right} />
            <p className="rp-muted small">Dot: score. Ring: wide. Square: saved, short or post. Both halves drawn the 1st-half way round.</p>
          </section>
          <section>
            <h2>Puckouts</h2>
            <Pitch dots={puckDots} leftLabel={labels.left} rightLabel={labels.right} />
            <table className="rp-table">
              <thead><tr><th>Won / taken</th><th style={{ color: tA.color }}>{tA.short}</th><th style={{ color: tB.color }}>{tB.short}</th></tr></thead>
              <tbody>{LENGTHS.map((l, i) => <tr key={l}><td>{l}</td><td>{A.lengths[i].won} / {A.lengths[i].total}</td><td>{B.lengths[i].won} / {B.lengths[i].total}</td></tr>)}</tbody>
            </table>
          </section>
        </div>

        {flow.scores.length > 0 && (
          <section className="rp-break">
            <h2>Running score (goals count as 3)</h2>
            <FlowChart match={match} flow={flow} />
          </section>
        )}

        {players.length > 0 && (
          <section className={flow.scores.length ? undefined : 'rp-break'}>
            <h2>Players</h2>
            <table className="rp-table rp-players">
              <thead><tr><th className="left">Player</th><th>Score</th><th>Shots</th><th>Success</th><th>Wides</th><th>T/O won</th><th>T/O lost</th><th>Hooks</th><th>Blocks</th><th>Tackles</th><th>Frees won</th><th>Frees conc.</th>{anySaves && <th>Saves</th>}{anyCards && <th>Cards</th>}</tr></thead>
              <tbody>{players.map(r => (
                <tr key={r.team + r.num}>
                  <td className="left"><strong style={{ color: match.teams[r.team].color }}>{r.num}</strong> {r.name}</td>
                  <td><strong>{r.score}</strong></td><td>{r.shots}</td><td>{r.success}</td><td>{r.wides}</td><td>{r.turnoversWon}</td><td>{r.turnoversLost}</td><td>{r.hooks}</td><td>{r.blocks}</td><td>{r.tackles}</td><td>{r.freesWon}</td><td>{r.freesConceded}</td>{anySaves && <td>{r.saves}</td>}{anyCards && <td>{r.cards || '–'}</td>}
                </tr>
              ))}</tbody>
            </table>
            <p className="rp-muted small">Score is goals-points; (f) counts points from frees, 65s and sidelines.</p>
          </section>
        )}
        <footer className="rp-muted small">Made with Hurling Stats Tagger</footer>
      </article>
    </div>
  )
}

function bestLength(s: TeamStats): string {
  let best = -1, label = 'no taps to tell'
  s.lengths.forEach((l, i) => {
    if (!l.total) return
    const r = l.won / l.total
    if (r > best) { best = r; label = `${LENGTHS[i].split(' (')[0].toLowerCase()} (${l.won}/${l.total})` }
  })
  return label
}
