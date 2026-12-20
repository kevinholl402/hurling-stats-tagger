import { useState } from 'react'
import { canEmbedYoutube } from '../lib/video'

interface Props {
  pickVideo: (f: File) => void
  setLink: (link: string) => boolean
  current?: string
}

/** Choose a video file from this computer, or paste a YouTube link. */
export default function VideoChooser({ pickVideo, setLink, current }: Props) {
  const [link, setLinkText] = useState('')
  const [err, setErr] = useState('')
  function use() {
    if (setLink(link)) { setLinkText(''); setErr('') }
    else setErr('That is not a YouTube link. Hudl and other sites: download the video and choose the file instead.')
  }
  return (
    <div className="col gap">
      <div className="row gap center wrap">
        <label className="btn primary">Choose video file
          <input type="file" accept="video/*" hidden onChange={e => e.target.files?.[0] && pickVideo(e.target.files[0])} />
        </label>
        <span className="muted small">or</span>
        <input className="txt grow" type="url" placeholder="Paste a YouTube link" aria-label="YouTube link" value={link}
          onChange={e => setLinkText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') use() }} />
        <button className="btn" onClick={use} disabled={!link.trim()}>Use link</button>
      </div>
      {current && <span className="muted small">{current}</span>}
      {err && <span className="flagtext small" role="alert">{err}</span>}
      {!canEmbedYoutube() && <span className="muted small">YouTube links only play when the app is opened from its web address, not from a saved file.</span>}
      <span className="muted small">YouTube videos must be Public or Unlisted. Private videos will not play here.</span>
    </div>
  )
}
