import { useEffect, useMemo, useState } from 'react'
import type { Match } from './lib/types'
import { loadMatches, loadTaught, newMatch, saveMatches, saveTaught } from './lib/storage'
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
  const [currentId, setCurrentId] = useState<string>(() => matches[0].id)
  const [screen, setScreen] = useState<Screen>('setup')
  const [file, setFile] = useState<{ url: string; name: string } | null>(null)
  const [contrast, setContrast] = useState(false)
  const [taught, setTaught] = useState<Taught[]>(loadTaught)
  useEffect(() => saveTaught(taught), [taught])
  const backup = useBackup(matches, taught)
  const [claude, setClaude] = useState<ClaudeSettings>(loadClaude)
  useEffect(() => saveClaude(claude), [claude])

  const match = useMemo(() => matches.find(m => m.id === currentId) ?? matches[0], [matches, currentId])

  useEffect(() => {
    const id = setTimeout(() => saveMatches(matches), 300)
    return () => clearTimeout(id)
  }, [matches])

  function update(fn: (m: Match) => Match) {
    setMatches(list => list.map(m => (m.id === match.id ? fn(m) : m)))
  }

  function pickVideo(f: File) {
    if (file) URL.revokeObjectURL(file.url)
    setFile({ url: URL.createObjectURL(f), name: f.name })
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
    () => (ytId ? { kind: 'youtube', id: ytId, name: 'YouTube video' } : file ? { kind: 'file', ...file } : null),
    [ytId, file])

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
        {screen === 'setup' && (
          <Setup match={match} matches={matches} update={update} video={video} pickVideo={pickVideo} setLink={setLink} taught={taught} setTaught={setTaught} claude={claude} setClaude={setClaude}
            select={id => setCurrentId(id)}
            create={() => { const m = newMatch(); setMatches(l => [m, ...l]); setCurrentId(m.id) }}
            restore={(list: SavedMatch[], words) => {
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
