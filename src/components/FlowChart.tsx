import { useState } from 'react'
import type { PointerEvent } from 'react'
import type { Match, TeamId } from '../lib/types'
import type { Flow } from '../lib/flow'
import { matchTime } from '../lib/stats'
import { playerName } from '../lib/view'

const W = 900, H = 300, L = 34, R = 92, T = 14, B = 34

/** Running score of both teams through the match, as two stepped lines. */
export default function FlowChart({ match, flow }: { match: Match; flow: Flow }) {
  const [hover, setHover] = useState<number | null>(null)
  const { scores, end, halfAt } = flow
  const last = scores[scores.length - 1]
  const top = Math.max(5, Math.ceil(Math.max(last?.a ?? 0, last?.b ?? 0) / 5) * 5)
  const x = (min: number) => L + (min / end) * (W - L - R)
  const y = (pts: number) => H - B - (pts / top) * (H - T - B)
  const path = (t: 'a' | 'b') => `M ${x(0)} ${y(0)} ` + scores.map(s => `H ${x(s.min)} V ${y(s[t])}`).join(' ') + ` H ${x(end)}`
  const step = top > 20 ? 10 : 5
  const ticksY = Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step)
  const ticksX: [number, string][] = []
  for (let m = 0; m < halfAt; m += 10) ticksX.push([m, `${m}`])
  if (end > halfAt) for (let m = 10; halfAt + m < end; m += 10) ticksX.push([halfAt + m, `${m}`])

  // Labels at the line ends, kept a line apart when the scores are close.
  const ends = ([['A', last?.a ?? 0], ['B', last?.b ?? 0]] as [TeamId, number][]).map(([t, v]) => ({ t, v, y: y(v) }))
  const [hi, lo] = ends[0].v >= ends[1].v ? [ends[0], ends[1]] : [ends[1], ends[0]]
  const gap = 18 - (lo.y - hi.y)
  if (gap > 0) { hi.y -= gap / 2; lo.y += gap / 2 }

  function move(e: PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    const min = (((e.clientX - r.left) / r.width) * W - L) / (W - L - R) * end
    let best = -1
    scores.forEach((s, i) => { if (best < 0 || Math.abs(s.min - min) < Math.abs(scores[best].min - min)) best = i })
    setHover(best < 0 ? null : best)
  }
  const h = hover !== null ? scores[hover] : null

  return (
    <div className="flow">
      <svg viewBox={`0 0 ${W} ${H}`} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHover(null)} role="img"
        aria-label={`Running score. Final: ${match.teams.A.name} ${last?.a ?? 0}, ${match.teams.B.name} ${last?.b ?? 0} points in total.`}>
        {ticksY.map(v => <g key={v}><line className="flow-grid" x1={L} x2={W - R} y1={y(v)} y2={y(v)} /><text className="flow-tick" x={L - 8} y={y(v) + 4} textAnchor="end">{v}</text></g>)}
        {ticksX.map(([m, l]) => <text key={m} className="flow-tick" x={x(m)} y={H - B + 18} textAnchor="middle">{l}</text>)}
        {end > halfAt && <g><line className="flow-half" x1={x(halfAt)} x2={x(halfAt)} y1={T} y2={H - B} /><text className="flow-tick" x={x(halfAt)} y={H - B + 18} textAnchor="middle">Half time</text></g>}
        {h && <line className="flow-half" x1={x(h.min)} x2={x(h.min)} y1={T} y2={H - B} />}
        {(['B', 'A'] as TeamId[]).map(t => <path key={t} d={path(t === 'A' ? 'a' : 'b')} fill="none" stroke={match.teams[t].color} strokeWidth={2.5} strokeLinejoin="round" />)}
        {scores.filter(s => s.e.action === 'Goal').map(s => <circle key={s.e.id} className="flow-goal" cx={x(s.min)} cy={y(s.team === 'A' ? s.a : s.b)} r={5.5} fill={match.teams[s.team].color} />)}
        {h && <circle className="flow-goal" cx={x(h.min)} cy={y(h.team === 'A' ? h.a : h.b)} r={6.5} fill={match.teams[h.team].color} />}
        {[hi, lo].map(l => (
          <g key={l.t}>
            <circle cx={W - R + 10} cy={l.y} r={4.5} fill={match.teams[l.t].color} />
            <text className="flow-end" x={W - R + 20} y={l.y + 5}>{match.teams[l.t].short} {l.v}</text>
          </g>
        ))}
      </svg>
      {h && (
        <div className={'flow-tip' + (x(h.min) > W / 2 ? ' before' : '')} style={{ left: `${(x(h.min) / W) * 100}%` }}>
          <strong>{match.teams.A.short} {h.a} – {h.b} {match.teams.B.short}</strong>
          <span>{h.e.action}: {playerName(match, h.team, h.e.num)}</span>
          <span className="muted">{h.e.half === 1 ? '1st half' : '2nd half'} {matchTime(match, h.e.half, h.e.t)}</span>
        </div>
      )}
    </div>
  )
}
