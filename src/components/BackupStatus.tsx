import type { Backup } from '../lib/useBackup'

const clock = (d: Date) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

/** Top-bar backup button: shows whether the work is safe, and sets up or makes a backup. */
export default function BackupStatus({ b, hasEvents }: { b: Backup; hasEvents: boolean }) {
  if (b.mode === 'on') {
    return <span className="backup ok" title={`Every change is saved to ${b.fileName}`}>✓ Backed up{b.savedAt ? ` ${clock(b.savedAt)}` : ''}</span>
  }
  if (b.mode === 'reconnect') {
    return <button className="btn warn" onClick={() => void b.reconnect()} title="The browser needs your OK again to keep writing the backup file">Turn backup back on</button>
  }
  const risky = hasEvents && b.unsaved > 0
  return (
    <button className={'btn ' + (risky ? 'warn' : 'ghost')} onClick={() => (b.auto ? void b.setUp() : b.downloadNow())}
      title={b.auto ? 'Choose a file and the app keeps it up to date after every change' : 'Download a backup of every match'}>
      {b.auto ? 'Set up backup' : 'Save backup'}{risky ? ' ⚠' : ''}
    </button>
  )
}

/** A reminder at half time and full time when nothing is backing up automatically. */
export function BackupNudge({ b, when }: { b: Backup; when: string }) {
  if (b.mode === 'on' || b.unsaved === 0) return null
  return (
    <div className="card row gap center wrap attention" role="status">
      <span className="grow small"><strong>{when}: save a backup.</strong> Matches only live in this browser until you do.{b.auto ? ' Set it up once and it saves itself after every change.' : ''}</span>
      {b.mode === 'reconnect'
        ? <button className="btn primary" onClick={() => void b.reconnect()}>Turn backup back on</button>
        : b.auto
          ? <button className="btn primary" onClick={() => void b.setUp()}>Set up automatic backup</button>
          : null}
      <button className="btn" onClick={b.downloadNow}>Download a backup now</button>
    </div>
  )
}
