// Backups of every match to a file on the computer.
// Chrome and Edge can keep writing to one chosen file after every change; other
// browsers download a copy when asked.
import type { Match } from './types'
import type { Taught } from './parse'
import { uid } from './storage'

export interface BackupFile {
  app: 'hurling-stats-tagger'
  version: 1
  savedAt: string
  matches: Match[]
  taught: Taught[]
}

export function backupJson(matches: Match[], taught: Taught[]): string {
  const b: BackupFile = { app: 'hurling-stats-tagger', version: 1, savedAt: new Date().toISOString(), matches, taught }
  return JSON.stringify(b, null, 1)
}

const isMatch = (m: unknown): m is Match => {
  const x = m as Match
  return !!x && typeof x === 'object' && !!x.teams?.A && !!x.teams?.B && Array.isArray(x.events)
}

/** Reads a backup file or a single saved match. */
export function readSaved(text: string): { matches: Match[]; taught: Taught[]; backup: boolean } {
  const data = JSON.parse(text) as Partial<BackupFile> | Match
  if ((data as BackupFile).app === 'hurling-stats-tagger' && Array.isArray((data as BackupFile).matches)) {
    const b = data as BackupFile
    const taught = Array.isArray(b.taught) ? b.taught.filter(t => t && typeof t.heard === 'string' && typeof t.meant === 'string') : []
    return { matches: b.matches.filter(isMatch), taught, backup: true }
  }
  if (isMatch(data)) return { matches: [{ ...data, id: uid() }], taught: [], backup: false }
  throw new Error('That file is not a match or a backup from this app.')
}

// ---- The chosen backup file (Chrome and Edge) ----

interface Handle {
  name: string
  createWritable(): Promise<{ write(d: string): Promise<void>; close(): Promise<void> }>
  queryPermission?(o: { mode: 'readwrite' }): Promise<PermissionState>
  requestPermission?(o: { mode: 'readwrite' }): Promise<PermissionState>
}
type Picker = (o: object) => Promise<Handle>

export const autoBackupSupported = () => typeof window !== 'undefined' && 'showSaveFilePicker' in window

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open('hurling-stats-tagger', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('kv')
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}
async function kv<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const d = await db()
  return new Promise((resolve, reject) => {
    const req = fn(d.transaction('kv', mode).objectStore('kv'))
    req.onsuccess = () => resolve(req.result as T)
    req.onerror = () => reject(req.error)
  })
}

export async function chooseBackupFile(): Promise<Handle> {
  const pick = (window as unknown as { showSaveFilePicker: Picker }).showSaveFilePicker
  const h = await pick({ suggestedName: 'hurling-stats-backup.json', types: [{ description: 'Backup', accept: { 'application/json': ['.json'] } }] })
  await kv('readwrite', s => s.put(h, 'backup'))
  return h
}

export async function savedHandle(): Promise<Handle | null> {
  try { return (await kv<Handle | undefined>('readonly', s => s.get('backup'))) ?? null } catch { return null }
}

export async function forgetBackupFile(): Promise<void> {
  try { await kv('readwrite', s => s.delete('backup')) } catch { /* ignore */ }
}

/** Whether we can write without asking; asking needs a click. */
export async function permission(h: Handle, ask: boolean): Promise<boolean> {
  if (!h.queryPermission) return true
  if ((await h.queryPermission({ mode: 'readwrite' })) === 'granted') return true
  if (!ask || !h.requestPermission) return false
  return (await h.requestPermission({ mode: 'readwrite' })) === 'granted'
}

export async function writeBackup(h: Handle, json: string): Promise<void> {
  const w = await h.createWritable()
  await w.write(json)
  await w.close()
}

export type { Handle as BackupHandle }
