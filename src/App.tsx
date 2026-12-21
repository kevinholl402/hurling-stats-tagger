import { useEffect, useMemo, useRef, useState } from 'react'
import type { Match } from './lib/types'
import { KEY, loadCurrent, loadMatches, loadTaught, newMatch, saveCurrent, saveMatches, saveTaught } from './lib/storage'
import type { Taught } from './lib/parse'
import { scoreline } from './lib/stats'
import type { VideoSource } from './lib/video'
import { youtubeId } from './lib/video'
import InstallButton from './components/InstallButton'
import BackupStatus from './components/BackupStatus'
import { useBackup } from './lib/useBackup'
import { loadClaude, saveClaude } from './lib/claude'
import type { ClaudeSettings } from './lib/claude'
import type { Match as SavedMatch } from './lib/types'
import Setup from './screens/Setup'
import Tag from './screens/Tag'
import Review from './screens/Review'
import Stats from './screens/Stats'
import Report from './screens/Report'
import Season from './screens/Season'

type Screen = 'setup' | 'tag' | 'review' | 'stats' | 'report' | 'season'

export default function App() {
  const [matches, setMatches] = useState<Match[]>(() => {
    const list = loadMatches()
    return list.length ? list : [newMatch()]
  })
  const [currentId, setCurrentId] = useState<string>(() => { const id = loadCurrent(); return matches.some(m => m.id === id) ? id : matches[0].id })
  useEffect(() => saveCurrent(currentId), [currentId])
  const unsaved = useRef<Match[] | null>(null)
  const [saveFailed, setSaveFailed] = useState(false)
  const [screen, setScreen] = useState<Screen>('setup')
  const [file, setFile] = useState<{ url: string; name: string; matchId: string } | null>(null)
  const [contrast, setContrast] = useState(false)
  const [taught, setTaught] = useState<Taught[]>(loadTaught)
  useEffect(() => saveTaught(taught), [taught])
  const backup = useBackup(matches, taught)
  const [claude, setClaude] = useState<ClaudeSettings>(loadClaude)
  useEffect(() => saveClaude(claude), [claude])

  const match = useMemo(() => matches.find(m => m.id === currentId) ?? matches[0], [matches, currentId])

  useEffect(() => {
    const id = setTimeout(() => { unsaved.current = null; setSaveFailed(!saveMatches(matches)) }, 300)
    unsaved.current = matches
    return () => clearTimeout(id)
  }, [matches])
  useEffect(() => {
    // Closing the tab straight after a tag must not lose it.
    const flush = () => { if (unsaved.current) { saveMatches(unsaved.current); unsaved.current = null } }
    // The installed app and a browser tab share one store: follow changes made in the other window
    // so that neither writes an old copy over the newer one.
    const follow = (e: StorageEvent) => {
      if (e.key !== KEY || !e.newValue) return
      const list = loadMatches()
      if (list.length) setMatches(list)
    }
    window.addEventListener('pagehide', flush)
    window.addEventListener('storage', follow)
    // Ask the browser not to clear the matches when it is short of space.
    void navigator.storage?.persist?.().catch(() => false)
    return () => { window.removeEventListener('pagehide', flush); window.removeEventListener('storage', follow) }
  }, [])

  function update(fn: (m: Match) => Match) {
    setMatches(list => list.map(m => (m.id === match.id ? fn(m) : m)))
  }

  function pickVideo(f: File) {
    if (file) URL.revokeObjectURL(file.url)
    setFile({ url: URL.createObjectURL(f), name: f.name, matchId: match.id })
    update(m => ({ ...m, videoName: f.name, videoUrl: '' }))
  }

  /** Saves a YouTube link with the match. Returns false if it is not a YouTube link. */
  function setLink(link: string): boolean {
    if (!youtubeId(link)) return false
    if (file) URL.revokeObjectURL(file.url)
    setFile(null)
    update(m => ({ ...m, videoUrl: link.trim(), videoName: 'YouTube video' }))
    return true
  }

  const ytId = match.videoUrl ? youtubeId(match.videoUrl) : null
  const video: VideoSource | null = useMemo(
    () => (ytId ? { kind: 'youtube', id: ytId, name: 'YouTube video' } : file?.matchId === match.id ? { kind: 'file', url: file.url, name: file.name } : null),
    // A chosen file belongs to one match: another match must not be tagged against it.
    [ytId, file, match.id])

  const a = scoreline(match.events, 'A'), b = scoreline(match.events, 'B')
  const tabs: [Screen, string][] = [['setup', 'Setup'], ['tag', 'Tag video'], ['review', 'Review'], ['stats', 'Stats'], ['season', 'Season']]

  return (
    <div className={'app' + (contrast ? ' contrast' : '')}>
      <header className="topbar">
        <div className="brand">
          <strong>Hurling Stats Tagger</strong>
          <span className="muted small">{match.name} · {match.date}</span>
        </div>
        <nav className="tabs" aria-label="Screens">
          {tabs.map(([id, label]) => (
            <button key={id} className={'tab' + (screen === id ? ' on' : '')} aria-current={screen === id ? 'page' : undefined} onClick={() => setScreen(id)}>{label}</button>
          ))}
        </nav>
        <InstallButton />
        <BackupStatus b={backup} hasEvents={matches.some(m => m.events.length > 0)} />
        <button className="btn ghost iconbtn" aria-pressed={contrast} aria-label="High contrast for bright light" title="High contrast for bright light" onClick={() => setContrast(c => !c)}>{contrast ? '☀ On' : '☀'}</button>
        <div className="scorebox" aria-label="Score">
          <span style={{ color: match.teams.A.color }}>{match.teams.A.short} {a.text}</span>
          <span className="muted"> – </span>
          <span style={{ color: match.teams.B.color }}>{b.text} {match.teams.B.short}</span>
        </div>
      </header>
      <main className="screen">
        {saveFailed && (
          <div className="card row gap center wrap attention savefail" role="alert">
            <span className="grow"><strong>This browser couldn't save your last changes.</strong> Its storage is full or blocked. Download a backup before you close the app.</span>
            <button className="btn primary" onClick={backup.downloadNow}>Download a backup now</button>
          </div>
        )}
        {screen === 'setup' && (
          <Setup match={match} matches={matches} update={update} video={video} pickVideo={pickVideo} setLink={setLink} taught={taught} setTaught={setTaught} claude={claude} setClaude={setClaude}
            select={id => setCurrentId(id)}
            create={() => { const m = newMatch(match); setMatches(l => [m, ...l]); setCurrentId(m.id) }}
            restore={(list: SavedMatch[], words) => {
              // A backup can be older than what is here. Ask before anything is replaced.
              const differs = list.filter(x => { const here = matches.find(m => m.id === x.id); return here && JSON.stringify(here) !== JSON.stringify(x) })
              if (differs.length && !window.confirm(`${differs.map(d => d.name).join(', ')}: this browser has a different version. Press OK to replace it with the one in the file, or Cancel to keep the one here.`))
                list = list.filter(x => !differs.includes(x))
              setMatches(l => [...list, ...l.filter(m => !list.some(x => x.id === m.id))])
              if (list.length) setCurrentId(list[0].id)
              if (words.length) setTaught(t => [...t.filter(x => !words.some(w => w.heard.toLowerCase() === x.heard.toLowerCase())), ...words])
            }}
            remove={id => setMatches(l => { const rest = l.filter(m => m.id !== id); const next = rest.length ? rest : [newMatch()]; setCurrentId(next[0].id); return next })}
            go={() => setScreen('tag')} />
        )}
        {screen === 'tag' && <Tag match={match} update={update} taught={taught} backup={backup} claude={claude} video={video} pickVideo={pickVideo} setLink={setLink} done={() => setScreen('review')} />}
        {screen === 'review' && <Review match={match} update={update} video={video} taught={taught} setTaught={setTaught} backup={backup} claude={claude} finish={() => setScreen('stats')} />}
        {screen === 'stats' && <Stats match={match} report={() => setScreen('report')} />}
        {screen === 'season' && <Season matches={matches} open={id => { setCurrentId(id); setScreen('stats') }} />}
        {screen === 'report' && <Report match={match} back={() => setScreen('stats')} />}
      </main>
    </div>
  )
}
