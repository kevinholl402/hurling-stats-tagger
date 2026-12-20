import { useState } from 'react'
import type { ClaudeSettings } from '../lib/claude'

/** Setup card for the optional Claude call reader. */
export default function ClaudeSettingsCard({ s, set }: { s: ClaudeSettings; set: (s: ClaudeSettings) => void }) {
  const [show, setShow] = useState(false)
  return (
    <section className="card col gap">
      <h3>Claude call reader (optional)</h3>
      <p className="muted small">When the built-in reader can't work out a call, Claude reads it using the team sheets and your taught words, and fills it in. Calls it isn't sure about stay in your check list. It needs internet and your own Anthropic API key (from console.anthropic.com). Costs roughly a cent for each call it reads, which comes to well under €1 for a match.</p>
      <div className="row gap center wrap">
        <input className="txt grow" type={show ? 'text' : 'password'} placeholder="Anthropic API key (sk-ant-…)" aria-label="Anthropic API key" autoComplete="off"
          value={s.apiKey} onChange={e => set({ ...s, apiKey: e.target.value })} />
        <button className="btn ghost small" onClick={() => setShow(v => !v)}>{show ? 'Hide' : 'Show'}</button>
        <label className="check"><input type="checkbox" checked={s.on} disabled={!s.apiKey.trim()} onChange={e => set({ ...s, on: e.target.checked })} /> Use Claude for unclear calls</label>
        {s.apiKey && <button className="btn ghost small" onClick={() => set({ apiKey: '', on: false })}>Remove key</button>}
      </div>
      <p className="muted small">The key is kept only in this browser on this computer, and is not in backups or match files. Anyone using this computer's browser could use it, so set a monthly spend limit in the Anthropic console.</p>
    </section>
  )
}
