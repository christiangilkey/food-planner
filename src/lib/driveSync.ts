/**
 * Google sign-in and sync through the person's own Google Drive.
 *
 * The data lives in one file in Drive's hidden app folder ("appDataFolder"): only this app can see
 * it, and it never shows up among the person's own files. The scope asked for is drive.appdata, so
 * the app can't read anything else in their Drive. No server of ours is involved.
 *
 * What is uploaded is exactly what a backup holds (exportState): never the AI key, never the Onyx
 * token, never the Terms agreement.
 */
import type { AppState } from '../types'
import { getGoogleToken, type GoogleToken } from './googleTasks'
import { exportState, importState } from './store'

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata openid email'
const FILE_NAME = 'health-tracker.json'
const FILES = 'https://www.googleapis.com/drive/v3/files'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files'
const META_KEY = 'food-planner:sync'
const TOKEN_KEY = 'food-planner:sync-token'

/** The app's own Google client ID, built in so sign-in works on a brand-new device. */
export const BUILT_IN_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '').trim()

export function syncClientId(state: AppState): string {
  return BUILT_IN_CLIENT_ID || state.googleClientId.trim()
}

// ── What this device remembers about sync (kept out of AppState and out of backups) ──

export interface SyncMeta {
  email: string
  fileId: string
  /** Drive's modifiedTime for the copy this device last uploaded or downloaded. */
  remoteModifiedAt: string
  /** Hash of this device's data as of that sync, to tell whether it has changed since. */
  localHash: string
  lastSyncedAt: string
}

export function loadMeta(): SyncMeta | null {
  try {
    const m = JSON.parse(localStorage.getItem(META_KEY) ?? 'null') as Partial<SyncMeta> | null
    return m && typeof m.email === 'string' && typeof m.fileId === 'string'
      ? { email: m.email, fileId: m.fileId, remoteModifiedAt: String(m.remoteModifiedAt ?? ''), localHash: String(m.localHash ?? ''), lastSyncedAt: String(m.lastSyncedAt ?? '') }
      : null
  } catch { return null }
}
function saveMeta(m: SyncMeta | null) {
  if (m) localStorage.setItem(META_KEY, JSON.stringify(m))
  else localStorage.removeItem(META_KEY)
}

/** Short, stable fingerprint of a string (not for security; only "did it change"). */
export function hashText(s: string): string {
  let h = 5381
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0
  return `${s.length}:${(h >>> 0).toString(36)}`
}

// ── The decision, kept pure so it can be tested ──

export type SyncAction = 'upload' | 'download' | 'ask' | 'none'

/**
 * What to do when this device and Drive meet.
 * - First sign-in, nothing in Drive yet: this device's data goes up to the person's Google account.
 * - First sign-in on a fresh device (still at onboarding): Drive's copy comes down.
 * - Both have data and neither is known to be older: ask.
 * - After that, whichever side changed since the last sync wins; both changed means ask.
 */
export function decideSync(o: { remoteModifiedAt: string | null; meta: Pick<SyncMeta, 'remoteModifiedAt' | 'localHash'> | null; localHash: string; localHasData: boolean }): SyncAction {
  if (o.remoteModifiedAt === null) return o.localHasData ? 'upload' : 'none'
  if (!o.meta) return o.localHasData ? 'ask' : 'download'
  const remoteChanged = o.remoteModifiedAt !== o.meta.remoteModifiedAt
  const localChanged = o.localHash !== o.meta.localHash
  // An empty device (erased, or never set up) never overwrites the copy in Drive.
  if (!o.localHasData) return remoteChanged ? 'download' : 'none'
  if (remoteChanged && localChanged) return 'ask'
  if (remoteChanged) return 'download'
  if (localChanged) return 'upload'
  return 'none'
}

// ── Drive calls ──

async function drive(token: string, url: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, ...init.headers } })
  if (res.status === 401) { clearToken(); throw new SyncError('expired', 'Your Google sign-in expired. Tap Sync to sign in again.') }
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new SyncError('error', `Google Drive error ${res.status}${text.includes('accessNotConfigured') || text.includes('has not been used') ? ': the Google Drive API isn’t turned on for this app yet.' : ''}`)
  }
  return res
}

interface RemoteFile { id: string; modifiedTime: string }

async function findFile(token: string): Promise<RemoteFile | null> {
  const q = encodeURIComponent(`name='${FILE_NAME}' and trashed=false`)
  const res = await drive(token, `${FILES}?spaces=appDataFolder&q=${q}&fields=files(id,modifiedTime)&orderBy=modifiedTime desc&pageSize=1`)
  const { files } = (await res.json()) as { files?: RemoteFile[] }
  return files?.[0] ?? null
}

async function download(token: string, id: string): Promise<string> {
  return (await drive(token, `${FILES}/${encodeURIComponent(id)}?alt=media`)).text()
}

async function upload(token: string, json: string, id?: string): Promise<RemoteFile> {
  if (id) {
    const res = await drive(token, `${UPLOAD}/${encodeURIComponent(id)}?uploadType=media&fields=id,modifiedTime`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: json })
    return (await res.json()) as RemoteFile
  }
  const boundary = `ht${Math.random().toString(36).slice(2)}`
  const body = [
    `--${boundary}`, 'Content-Type: application/json; charset=UTF-8', '', JSON.stringify({ name: FILE_NAME, parents: ['appDataFolder'] }),
    `--${boundary}`, 'Content-Type: application/json', '', json,
    `--${boundary}--`, '',
  ].join('\r\n')
  const res = await drive(token, `${UPLOAD}?uploadType=multipart&fields=id,modifiedTime`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body })
  return (await res.json()) as RemoteFile
}

async function fetchEmail(token: string): Promise<string> {
  const res = await drive(token, 'https://www.googleapis.com/oauth2/v3/userinfo')
  const { email } = (await res.json()) as { email?: string }
  return email ?? ''
}

// ── Access token: kept until it expires (about an hour) so a reload doesn't ask again ──

function cachedToken(): string | null {
  try {
    const t = JSON.parse(localStorage.getItem(TOKEN_KEY) ?? 'null') as GoogleToken | null
    return t && t.expiresAt - 60_000 > Date.now() ? t.accessToken : null
  } catch { return null }
}
function clearToken() { localStorage.removeItem(TOKEN_KEY) }

class SyncError extends Error {
  readonly kind: 'expired' | 'error'
  constructor(kind: 'expired' | 'error', message: string) { super(message); this.kind = kind }
}

// ── The controller: one per page, driven by App, read by any screen ──

export type SyncStatus = 'off' | 'idle' | 'syncing' | 'needs-tap' | 'conflict' | 'error'
export interface SyncView { status: SyncStatus; email: string; lastSyncedAt: string; error: string; available: boolean }

type Getter = () => AppState
type Setter = (s: AppState) => void

let getState: Getter | null = null
let setState: Setter | null = null
let view: SyncView = initialView()
const listeners = new Set<() => void>()
let pushTimer: ReturnType<typeof setTimeout> | undefined
let conflict: { token: string; remote: RemoteFile; email: string } | null = null
let busy = false

function initialView(): SyncView {
  const m = loadMeta()
  return { status: m ? 'idle' : 'off', email: m?.email ?? '', lastSyncedAt: m?.lastSyncedAt ?? '', error: '', available: true }
}
function set(v: Partial<SyncView>) { view = { ...view, ...v }; listeners.forEach((l) => l()) }

export const syncStore = {
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l) } },
  get: () => view,
}

/** App calls this once so sync can read and replace the current state. */
export function bindSync(get: Getter, put: Setter, available: boolean) {
  getState = get
  setState = put
  if (view.available !== available) set({ available })
}

const localHashOf = (s: AppState) => hashText(exportState(s))
/** "Has data" means the person got past onboarding; a fresh device has nothing worth keeping. */
const hasData = (s: AppState) => s.setupDone

async function token(interactive: boolean, first: boolean): Promise<string> {
  const cached = cachedToken()
  if (cached) return cached
  if (!interactive) throw new SyncError('expired', '')
  const st = getState?.()
  const id = st ? syncClientId(st) : BUILT_IN_CLIENT_ID
  if (!id) throw new SyncError('error', 'Google sign-in isn’t set up for this app yet.')
  const t = await getGoogleToken(id, DRIVE_SCOPE, first ? 'select_account' : '')
  localStorage.setItem(TOKEN_KEY, JSON.stringify(t))
  return t.accessToken
}

function recordSync(email: string, remote: RemoteFile, state: AppState) {
  const m: SyncMeta = { email, fileId: remote.id, remoteModifiedAt: remote.modifiedTime, localHash: localHashOf(state), lastSyncedAt: new Date().toISOString() }
  saveMeta(m)
  set({ status: 'idle', email, lastSyncedAt: m.lastSyncedAt, error: '' })
}

async function doUpload(tok: string, email: string, fileId?: string) {
  const state = getState!()
  const remote = await upload(tok, exportState(state), fileId)
  recordSync(email, remote, state)
}

async function doDownload(tok: string, email: string, remote: RemoteFile) {
  const json = await download(tok, remote.id)
  const next = importState(json, getState!())
  setState!(next)
  recordSync(email, remote, next)
}

/**
 * Meet Drive and settle who is newer. `interactive` means a tap started it, so Google's window may
 * open; otherwise it only runs with a token still in hand.
 */
async function reconcile(interactive: boolean): Promise<void> {
  if (!getState || !setState || busy) return
  const meta = loadMeta()
  busy = true
  set({ status: 'syncing', error: '' })
  try {
    const tok = await token(interactive, !meta)
    const email = meta?.email || (await fetchEmail(tok))
    const remote = await findFile(tok)
    const state = getState()
    const action = decideSync({ remoteModifiedAt: remote?.modifiedTime ?? null, meta, localHash: localHashOf(state), localHasData: hasData(state) })
    if (action === 'upload') await doUpload(tok, email, remote?.id)
    else if (action === 'download' && remote) await doDownload(tok, email, remote)
    else if (action === 'ask' && remote) { conflict = { token: tok, remote, email }; set({ status: 'conflict', email }) }
    else if (remote) recordSync(email, remote, state)
    else { saveMeta({ email, fileId: '', remoteModifiedAt: '', localHash: localHashOf(state), lastSyncedAt: '' }); set({ status: 'idle', email }) }
  } catch (e) {
    if (e instanceof SyncError && e.kind === 'expired') set({ status: meta ? 'needs-tap' : 'off', error: e.message })
    else set({ status: meta ? 'error' : 'off', error: e instanceof Error ? e.message : 'Sync failed.' })
  } finally {
    busy = false
  }
}

/** Sign in with Google (from a tap). First time: this device's data goes up, or Drive's comes down. */
export function signIn() { return reconcile(true) }
/** Sync now (from a tap). */
export function syncNow() { return reconcile(true) }
/** Quiet check on open or when the app comes back to the front; never opens a Google window. */
export function syncQuietly() { if (loadMeta()) void reconcile(false) }

/** Both sides had data: keep this device's (upload) or take Drive's (download). */
export async function resolveConflict(keep: 'device' | 'drive') {
  if (!conflict) return
  const { token: tok, remote, email } = conflict
  conflict = null
  busy = true
  set({ status: 'syncing' })
  try {
    if (keep === 'device') await doUpload(tok, email, remote.id)
    else await doDownload(tok, email, remote)
  } catch (e) {
    set({ status: 'error', error: e instanceof Error ? e.message : 'Sync failed.' })
  } finally {
    busy = false
  }
}

/** Called on every change: uploads a few seconds after the last edit, while signed in. */
export function schedulePush(state: AppState) {
  const meta = loadMeta()
  if (!meta || busy || view.status === 'conflict') return
  if (localHashOf(state) === meta.localHash) return
  clearTimeout(pushTimer)
  pushTimer = setTimeout(() => {
    const tok = cachedToken()
    if (!tok) { set({ status: 'needs-tap' }); return }
    void reconcile(false)
  }, 3000)
}

/** Stop syncing on this device. The copy in Drive stays; this device's data stays too. */
export function signOut() {
  clearTimeout(pushTimer)
  conflict = null
  saveMeta(null)
  clearToken()
  set({ status: 'off', email: '', lastSyncedAt: '', error: '' })
}
