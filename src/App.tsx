import { useEffect, useMemo, useState } from 'react'
import type { Match } from './lib/types'
import { loadMatches, newMatch, saveMatches } from './lib/storage'
import { scoreline } from './lib/stats'
import Setup from './screens/Setup'
import Tag from './screens/Tag'
import Review from './screens/Review'
import Stats from './screens/Stats'

type Screen = 'setup' | 'tag' | 'review' | 'stats'

export default function App() {
  const [matches, setMatches] = useState<Match[]>(() => {
    const list = loadMatches()
    return list.length ? list : [newMatch()]
  })
  const [currentId, setCurrentId] = useState<string>(() => matches[0].id)
  const [screen, setScreen] = useState<Screen>('setup')
  const [video, setVideo] = useState<{ url: string; name: string } | null>(null)
  const [contrast, setContrast] = useState(false)

  const match = useMemo(() => matches.find(m => m.id === currentId) ?? matches[0], [matches, currentId])

  useEffect(() => {
    const id = setTimeout(() => saveMatches(matches), 300)
    return () => clearTimeout(id)
  }, [matches])

  function update(fn: (m: Match) => Match) {
    setMatches(list => list.map(m => (m.id === match.id ? fn(m) : m)))
  }

  function pickVideo(file: File) {
    if (video) URL.revokeObjectURL(video.url)
    setVideo({ url: URL.createObjectURL(file), name: file.name })
    update(m => ({ ...m, videoName: file.name }))
  }

  const a = scoreline(match.events, 'A'), b = scoreline(match.events, 'B')
  const tabs: [Screen, string][] = [['setup', 'Setup'], ['tag', 'Tag video'], ['review', 'Review'], ['stats', 'Stats']]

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
        <button className="btn ghost" aria-pressed={contrast} onClick={() => setContrast(c => !c)}>High contrast {contrast ? 'on' : 'off'}</button>
        <div className="scorebox" aria-label="Score">
          <span style={{ color: match.teams.A.color }}>{match.teams.A.short} {a.text}</span>
          <span className="muted"> – </span>
          <span style={{ color: match.teams.B.color }}>{b.text} {match.teams.B.short}</span>
        </div>
      </header>
      <main className="screen">
        {screen === 'setup' && (
          <Setup match={match} matches={matches} update={update} video={video} pickVideo={pickVideo}
            select={id => setCurrentId(id)}
            create={() => { const m = newMatch(); setMatches(l => [m, ...l]); setCurrentId(m.id) }}
            add={m => { setMatches(l => [m, ...l]); setCurrentId(m.id) }}
            remove={id => setMatches(l => { const rest = l.filter(m => m.id !== id); const next = rest.length ? rest : [newMatch()]; setCurrentId(next[0].id); return next })}
            go={() => setScreen('tag')} />
        )}
        {screen === 'tag' && <Tag match={match} update={update} video={video} pickVideo={pickVideo} done={() => setScreen('review')} />}
        {screen === 'review' && <Review match={match} update={update} video={video} />}
        {screen === 'stats' && <Stats match={match} />}
      </main>
    </div>
  )
}
