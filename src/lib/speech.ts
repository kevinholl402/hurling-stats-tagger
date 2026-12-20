// Thin wrapper over the browser's built-in speech recognition (Chrome and Edge).
// It keeps listening and restarts itself when the browser stops it.

interface RecognitionResultLike { isFinal: boolean; length: number; [i: number]: { transcript: string } }
interface RecognitionEventLike { resultIndex: number; results: ArrayLike<RecognitionResultLike> }
interface RecognitionLike {
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  lang: string
  onresult: ((e: RecognitionEventLike) => void) | null
  onend: (() => void) | null
  onerror: ((e: { error: string }) => void) | null
  start(): void
  stop(): void
}

type Ctor = new () => RecognitionLike

function ctor(): Ctor | null {
  const w = window as unknown as { SpeechRecognition?: Ctor; webkitSpeechRecognition?: Ctor }
  return w.SpeechRecognition || w.webkitSpeechRecognition || null
}

export const speechSupported = () => !!ctor()

export interface Listener {
  stop(): void
}

export function listen(opts: {
  /** Every guess the browser made for one call, best guess first. */
  onFinal: (guesses: string[]) => void
  onInterim: (text: string) => void
  onError: (msg: string) => void
}): Listener | null {
  const C = ctor()
  if (!C) return null
  let stopped = false
  const r = new C()
  r.continuous = true
  r.interimResults = true
  r.maxAlternatives = 5
  r.lang = 'en-IE'
  r.onresult = e => {
    let interim = ''
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i]
      const text = res[0].transcript.trim()
      if (res.isFinal) {
        const guesses: string[] = []
        for (let k = 0; k < res.length; k++) { const g = res[k]?.transcript.trim(); if (g && !guesses.includes(g)) guesses.push(g) }
        if (guesses.length) opts.onFinal(guesses)
      } else interim += text + ' '
    }
    opts.onInterim(interim.trim())
  }
  r.onerror = e => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
      stopped = true
      opts.onError('Microphone access was blocked. Allow the microphone for this page and try again.')
    } else if (e.error !== 'no-speech' && e.error !== 'aborted') {
      opts.onError('Speech recognition problem: ' + e.error)
    }
  }
  r.onend = () => {
    if (!stopped) {
      try { r.start() } catch { /* already running */ }
    }
  }
  try { r.start() } catch { /* ignore */ }
  return {
    stop() {
      stopped = true
      try { r.stop() } catch { /* ignore */ }
    },
  }
}
