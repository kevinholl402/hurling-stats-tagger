import { useEffect, useState } from 'react'

interface InstallPrompt extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/** Shows "Install app" when the browser offers to install the app (Chrome and Edge). */
export default function InstallButton() {
  const [evt, setEvt] = useState<InstallPrompt | null>(null)
  useEffect(() => {
    const on = (e: Event) => { e.preventDefault(); setEvt(e as InstallPrompt) }
    const done = () => setEvt(null)
    window.addEventListener('beforeinstallprompt', on)
    window.addEventListener('appinstalled', done)
    return () => { window.removeEventListener('beforeinstallprompt', on); window.removeEventListener('appinstalled', done) }
  }, [])
  if (!evt) return null
  return (
    <button className="btn primary" onClick={async () => { await evt.prompt(); await evt.userChoice; setEvt(null) }}>Install app</button>
  )
}
