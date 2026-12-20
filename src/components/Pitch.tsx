import type { MouseEvent } from 'react'
import { PITCH_L, PITCH_W } from '../lib/types'

export interface Dot {
  id: string
  x: number
  y: number
  color: string
  shape?: 'dot' | 'ring' | 'square'
  selected?: boolean
  flagged?: boolean
  dim?: boolean
  label?: string
}

interface Props {
  dots: Dot[]
  onTap?: (x: number, y: number) => void
  onDot?: (id: string) => void
  leftLabel?: string
  rightLabel?: string
}

const LINE = 'rgba(255,255,255,0.85)'
const FAINT = 'rgba(255,255,255,0.45)'

/** A to-scale hurling pitch (145m x 90m). Taps report metres. */
export default function Pitch({ dots, onTap, onDot, leftLabel, rightLabel }: Props) {
  function tap(e: MouseEvent<SVGSVGElement>) {
    if (!onTap) return
    const r = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * PITCH_L
    const y = ((e.clientY - r.top) / r.height) * PITCH_W
    onTap(Math.round(x * 10) / 10, Math.round(y * 10) / 10)
  }
  const vline = (x: number, faint = false) => <line x1={x} y1={0} x2={x} y2={PITCH_W} stroke={faint ? FAINT : LINE} strokeWidth={0.35} />
  const lines = [13, 20, 45, 65]
  return (
    <div className="pitch-wrap">
      <svg viewBox={`0 0 ${PITCH_L} ${PITCH_W}`} className={'pitch' + (onTap ? ' tappable' : '')} onClick={tap} role={onTap ? 'button' : 'img'}
        aria-label={onTap ? 'Pitch: tap where it happened' : 'Pitch map'}>
        <rect x={0} y={0} width={PITCH_L} height={PITCH_W} fill="#2e7a48" />
        {Array.from({ length: 10 }, (_, i) => <rect key={i} x={i * 14.5} y={0} width={7.25} height={PITCH_W} fill="rgba(255,255,255,0.03)" />)}
        <rect x={0.2} y={0.2} width={PITCH_L - 0.4} height={PITCH_W - 0.4} fill="none" stroke={LINE} strokeWidth={0.5} />
        {vline(PITCH_L / 2)}
        {lines.map(m => <g key={m}>{vline(m, m === 13 || m === 45)}{vline(PITCH_L - m, m === 13 || m === 45)}</g>)}
        {/* Large and small rectangles */}
        <rect x={0} y={(PITCH_W - 19) / 2} width={13} height={19} fill="none" stroke={LINE} strokeWidth={0.35} />
        <rect x={0} y={(PITCH_W - 14) / 2} width={4.5} height={14} fill="none" stroke={LINE} strokeWidth={0.35} />
        <rect x={PITCH_L - 13} y={(PITCH_W - 19) / 2} width={13} height={19} fill="none" stroke={LINE} strokeWidth={0.35} />
        <rect x={PITCH_L - 4.5} y={(PITCH_W - 14) / 2} width={4.5} height={14} fill="none" stroke={LINE} strokeWidth={0.35} />
        {/* Arcs on the 20m lines */}
        <path d={`M 20 ${PITCH_W / 2 - 13} A 13 13 0 0 1 20 ${PITCH_W / 2 + 13}`} fill="none" stroke={LINE} strokeWidth={0.35} />
        <path d={`M ${PITCH_L - 20} ${PITCH_W / 2 - 13} A 13 13 0 0 0 ${PITCH_L - 20} ${PITCH_W / 2 + 13}`} fill="none" stroke={LINE} strokeWidth={0.35} />
        {/* Goals */}
        <rect x={-0.6} y={PITCH_W / 2 - 3.25} width={1.2} height={6.5} fill="#fff" />
        <rect x={PITCH_L - 0.6} y={PITCH_W / 2 - 3.25} width={1.2} height={6.5} fill="#fff" />
        {[20, 45, 65].map(m => (
          <g key={'l' + m} fontSize={2.6} fontWeight={700} fill="#fff" textAnchor="middle">
            <text x={m} y={PITCH_W - 1.6}>{m}</text>
            <text x={PITCH_L - m} y={PITCH_W - 1.6}>{m}</text>
          </g>
        ))}
        {dots.map(d => {
          const r = d.selected ? 2.2 : 1.6
          const common = {
            opacity: d.dim ? 0.35 : 1,
            onClick: onDot ? (e: MouseEvent) => { e.stopPropagation(); onDot(d.id) } : undefined,
            style: onDot ? { cursor: 'pointer' } : undefined,
          }
          return (
            <g key={d.id} {...common}>
              {d.label ? <title>{d.label}</title> : null}
              {d.shape === 'square'
                ? <rect x={d.x - r} y={d.y - r} width={r * 2} height={r * 2} fill="none" stroke={d.color} strokeWidth={0.8} />
                : d.shape === 'ring'
                  ? <circle cx={d.x} cy={d.y} r={r} fill="none" stroke={d.color} strokeWidth={0.8} />
                  : <circle cx={d.x} cy={d.y} r={r} fill={d.color} stroke={d.selected ? '#ffd166' : d.flagged ? '#e07a1f' : '#fff'} strokeWidth={d.selected || d.flagged ? 0.7 : 0.35} />}
            </g>
          )
        })}
      </svg>
      {leftLabel ? <span className="pitch-label left">{leftLabel}</span> : null}
      {rightLabel ? <span className="pitch-label right">{rightLabel}</span> : null}
    </div>
  )
}
