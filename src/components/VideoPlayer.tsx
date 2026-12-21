import { useEffect, useImperativeHandle, useRef, useState } from 'react'
import type { Ref } from 'react'
import type { VideoSource } from '../lib/video'
import { canEmbedYoutube } from '../lib/video'

/** The same controls whether the video is a local file or a YouTube link. */
export interface PlayerHandle {
  time: () => number
  seek: (t: number) => void
  play: () => void
  pause: () => void
  toggle: () => void
  setRate: (r: number) => void
}

interface Props {
  source: VideoSource
  controls?: boolean
  muted?: boolean
  /** Open the video at this point (seconds) instead of the start. */
  startAt?: number
  onPlaying?: (playing: boolean) => void
  ref?: Ref<PlayerHandle>
}

// Minimal typing for the parts of the YouTube IFrame API used here.
interface YTPlayer {
  getCurrentTime(): number
  seekTo(t: number, allowSeekAhead: boolean): void
  playVideo(): void
  pauseVideo(): void
  getPlayerState(): number
  setPlaybackRate(r: number): void
  mute(): void
  unMute(): void
  destroy(): void
}
interface YTNamespace {
  Player: new (el: HTMLElement, opts: object) => YTPlayer
}
declare global {
  interface Window { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void }
}

let apiPromise: Promise<YTNamespace> | null = null
function loadYouTubeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  if (!apiPromise) {
    apiPromise = new Promise((resolve, reject) => {
      const prev = window.onYouTubeIframeAPIReady
      window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(window.YT!) }
      const s = document.createElement('script')
      s.src = 'https://www.youtube.com/iframe_api'
      s.onerror = () => { apiPromise = null; reject(new Error('Could not reach YouTube.')) }
      document.head.appendChild(s)
    })
  }
  return apiPromise
}

const YT_ERRORS: Record<number, string> = {
  2: 'That YouTube link is not valid.',
  5: 'YouTube could not play this video here.',
  100: 'That video is private or was removed. Set it to Unlisted on YouTube.',
  101: 'The owner of this video does not allow it to play in other apps.',
  150: 'The owner of this video does not allow it to play in other apps.',
  153: 'YouTube needs the app opened from its web address, not a saved file.',
}

export default function VideoPlayer({ source, controls = false, muted = false, startAt = 0, onPlaying, ref }: Props) {
  const vid = useRef<HTMLVideoElement>(null)
  const holder = useRef<HTMLDivElement>(null)
  const yt = useRef<YTPlayer | null>(null)
  const ytReady = useRef(false)
  const lastT = useRef(startAt)
  const startRef = useRef(startAt)
  startRef.current = startAt
  // A seek or play asked for before YouTube was ready.
  const pending = useRef<{ seek: boolean; play: boolean }>({ seek: false, play: false })
  const [error, setError] = useState('')
  const mutedRef = useRef(muted)
  mutedRef.current = muted
  const onPlayingRef = useRef(onPlaying)
  onPlayingRef.current = onPlaying

  useImperativeHandle(ref, () => ({
    time: () => {
      if (source.kind === 'file') return vid.current?.currentTime ?? 0
      // Before it first plays, YouTube reports 0 whatever point it is cued to.
      if (yt.current && ytReady.current && ![-1, 5].includes(yt.current.getPlayerState())) lastT.current = yt.current.getCurrentTime()
      return lastT.current
    },
    seek: t => {
      const to = Math.max(0, t)
      if (source.kind === 'file') { if (vid.current) vid.current.currentTime = to }
      else {
        lastT.current = to
        if (yt.current && ytReady.current) yt.current.seekTo(to, true)
        else pending.current.seek = true
      }
    },
    play: () => { if (source.kind === 'file') void vid.current?.play(); else if (ytReady.current) yt.current?.playVideo(); else pending.current.play = true },
    pause: () => { if (source.kind === 'file') vid.current?.pause(); else if (ytReady.current) yt.current?.pauseVideo() },
    toggle: () => {
      if (source.kind === 'file') {
        const v = vid.current
        if (v) { if (v.paused) void v.play(); else v.pause() }
      } else if (yt.current && ytReady.current) {
        if (yt.current.getPlayerState() === 1) yt.current.pauseVideo(); else yt.current.playVideo()
      }
    },
    setRate: r => { if (source.kind === 'file') { if (vid.current) vid.current.playbackRate = r } else if (ytReady.current) yt.current?.setPlaybackRate(r) },
  }), [source])

  const ytId = source.kind === 'youtube' ? source.id : null
  useEffect(() => {
    if (!ytId || !holder.current) return
    if (!canEmbedYoutube()) { setError(YT_ERRORS[153]); return }
    setError('')
    let cancelled = false
    lastT.current = startRef.current
    const el = document.createElement('div')
    holder.current.appendChild(el)
    loadYouTubeApi().then(YT => {
      if (cancelled) return
      yt.current = new YT.Player(el, {
        videoId: ytId,
        width: '100%',
        height: '100%',
        playerVars: { playsinline: 1, rel: 0, controls: controls ? 1 : 0, disablekb: 1, start: Math.floor(startRef.current), origin: location.origin },
        events: {
          onReady: () => {
            ytReady.current = true
            if (mutedRef.current) yt.current?.mute()
            if (pending.current.seek) yt.current?.seekTo(lastT.current, true)
            if (pending.current.play) yt.current?.playVideo()
            pending.current = { seek: false, play: false }
          },
          onStateChange: (e: { data: number }) => {
            onPlayingRef.current?.(e.data === 1)
            // Clicking the video moves the keyboard into YouTube's frame; hand it back so the shortcuts keep working.
            if (!controls && document.activeElement?.tagName === 'IFRAME') (document.activeElement as HTMLElement).blur()
          },
          onError: (e: { data: number }) => setError(YT_ERRORS[e.data] ?? 'YouTube could not play this video.'),
        },
      })
    }).catch((err: Error) => setError(err.message + ' Check your internet connection.'))
    return () => {
      cancelled = true
      ytReady.current = false
      yt.current?.destroy()
      yt.current = null
      el.remove()
    }
  }, [ytId, controls])

  useEffect(() => {
    if (source.kind === 'file') { if (vid.current) vid.current.muted = muted }
    else if (yt.current && ytReady.current) { if (muted) yt.current.mute(); else yt.current.unMute() }
  }, [muted, source])

  if (source.kind === 'file') {
    return (
      <video ref={vid} src={source.url} className="video" controls={controls} muted={muted}
        onLoadedMetadata={e => { const v = e.currentTarget; if (startAt > 0 && v.currentTime === 0 && startAt < v.duration - 1) v.currentTime = startAt }}
        onPlay={() => onPlaying?.(true)} onPause={() => onPlaying?.(false)}
        onClick={controls ? undefined : () => { const v = vid.current; if (v) { if (v.paused) void v.play(); else v.pause() } }} />
    )
  }
  return (
    <div className="video yt">
      <div ref={holder} className="ytholder" />
      {error && <p className="yterror" role="alert">{error}</p>}
    </div>
  )
}
