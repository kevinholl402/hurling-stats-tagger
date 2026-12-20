import { useCallback, useEffect, useRef, useState } from 'react'
import type { Match } from './types'
import type { Taught } from './parse'
import type { BackupHandle } from './backup'
import { autoBackupSupported, backupJson, chooseBackupFile, forgetBackupFile, permission, savedHandle, writeBackup } from './backup'
import { download } from './view'

export type BackupMode = 'off' | 'on' | 'reconnect'

export interface Backup {
  mode: BackupMode
  fileName: string
  savedAt: Date | null
  /** Changes made since the last backup of any kind. */
  unsaved: number
  error: string
  auto: boolean
  setUp: () => Promise<void>
  reconnect: () => Promise<void>
  downloadNow: () => void
  stop: () => Promise<void>
}

const LAST_KEY = 'hurling-stats-tagger.lastBackup'

/** Keeps a backup file up to date (Chrome and Edge), or counts changes so the app can remind you. */
export function useBackup(matches: Match[], taught: Taught[]): Backup {
  const [handle, setHandle] = useState<BackupHandle | null>(null)
  const [mode, setMode] = useState<BackupMode>('off')
  const [savedAt, setSavedAt] = useState<Date | null>(() => { const s = localStorage.getItem(LAST_KEY); return s ? new Date(s) : null })
  const [unsaved, setUnsaved] = useState(0)
  const [error, setError] = useState('')
  const first = useRef(true)
  const latest = useRef({ matches, taught })
  latest.current = { matches, taught }

  const markSaved = () => { const d = new Date(); setSavedAt(d); setUnsaved(0); localStorage.setItem(LAST_KEY, d.toISOString()) }

  const write = useCallback(async (h: BackupHandle) => {
    try {
      await writeBackup(h, backupJson(latest.current.matches, latest.current.taught))
      markSaved()
      setError('')
    } catch {
      setError('Could not write the backup file. Choose it again.')
      setMode('reconnect')
    }
  }, [])

  // Pick up the file chosen on an earlier visit.
  useEffect(() => {
    if (!autoBackupSupported()) return
    void savedHandle().then(async h => {
      if (!h) return
      setHandle(h)
      setMode((await permission(h, false)) ? 'on' : 'reconnect')
    })
  }, [])

  // Count changes, and write them to the file a couple of seconds after they stop.
  useEffect(() => {
    if (first.current) { first.current = false; return }
    setUnsaved(n => n + 1)
    if (mode !== 'on' || !handle) return
    const id = setTimeout(() => void write(handle), 2000)
    return () => clearTimeout(id)
  }, [matches, taught, mode, handle, write])

  async function setUp() {
    try {
      const h = await chooseBackupFile()
      setHandle(h)
      setMode('on')
      await write(h)
    } catch { /* cancelled */ }
  }
  async function reconnect() {
    if (!handle) return setUp()
    if (await permission(handle, true)) { setMode('on'); await write(handle) }
  }
  function downloadNow() {
    const d = new Date()
    download(`hurling-stats-backup-${d.toISOString().slice(0, 10)}.json`, backupJson(latest.current.matches, latest.current.taught), 'application/json')
    markSaved()
  }
  async function stop() {
    await forgetBackupFile()
    setHandle(null)
    setMode('off')
  }

  return { mode, fileName: handle?.name ?? '', savedAt, unsaved, error, auto: autoBackupSupported(), setUp, reconnect, downloadNow, stop }
}
