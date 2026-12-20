/** Where the match video comes from: a file on this computer, or a YouTube link. */
export type VideoSource =
  | { kind: 'file'; url: string; name: string }
  | { kind: 'youtube'; id: string; name: string }

/** Pulls the 11-character video id out of any usual YouTube link, or returns null. */
export function youtubeId(input: string): string | null {
  const s = input.trim()
  if (/^[\w-]{11}$/.test(s)) return s
  let u: URL
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s)
  } catch {
    return null
  }
  const host = u.hostname.replace(/^(www|m|music)\./, '')
  let id: string | null = null
  if (host === 'youtu.be') id = u.pathname.split('/')[1] ?? null
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (u.pathname === '/watch') id = u.searchParams.get('v')
    else {
      const m = u.pathname.match(/^\/(embed|shorts|live|v)\/([\w-]{11})/)
      if (m) id = m[2]
    }
  }
  return id && /^[\w-]{11}$/.test(id) ? id : null
}

/** YouTube refuses to play embedded videos on a page opened straight from a file. */
export function canEmbedYoutube(): boolean {
  return typeof location !== 'undefined' && (location.protocol === 'https:' || location.protocol === 'http:')
}
