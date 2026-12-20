import { useState } from 'react'
import type { Taught } from '../lib/parse'

interface Props {
  taught: Taught[]
  setTaught: (fn: (t: Taught[]) => Taught[]) => void
}

/** The list of words the mic mishears and what was really said. Kept for every match. */
export default function TaughtWords({ taught, setTaught }: Props) {
  const [heard, setHeard] = useState('')
  const [meant, setMeant] = useState('')
  function add() {
    const h = heard.trim(), m = meant.trim()
    if (!h || !m) return
    setTaught(list => [...list.filter(x => x.heard.toLowerCase() !== h.toLowerCase()), { heard: h, meant: m }])
    setHeard(''); setMeant('')
  }
  return (
    <div className="col gap">
      <div className="row gap center wrap">
        <input className="txt grow" aria-label="It heard" placeholder="It heard (e.g. kill hen)" value={heard} onChange={e => setHeard(e.target.value)} />
        <span className="muted">→</span>
        <input className="txt grow" aria-label="I said" placeholder="I said (e.g. Gillane)" value={meant} onChange={e => setMeant(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') add() }} />
        <button className="btn" onClick={add} disabled={!heard.trim() || !meant.trim()}>Add</button>
      </div>
      {taught.length > 0 && (
        <div className="chips">
          {taught.map(t => (
            <span key={t.heard} className="chip">“{t.heard}” → {t.meant}
              <button className="chipx" aria-label={`Forget ${t.heard}`} onClick={() => setTaught(l => l.filter(x => x !== t))}>×</button>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
