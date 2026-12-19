import { useSyncExternalStore } from 'react'
import type { AppState } from '../types'
import { saveBackupFile } from '../lib/files'
import { exportState } from '../lib/store'
import { BUILT_IN_CLIENT_ID, resolveConflict, signIn, signOut, syncNow, syncStore } from '../lib/driveSync'
import { Icon } from './Icon'

export const useSync = () => useSyncExternalStore(syncStore.subscribe, syncStore.get)

/** Sync needs a Google client ID (built in, or the person's own) and a browser (not the Android app yet). */
export function canSync(state: AppState, available: boolean) {
  return available && !!(BUILT_IN_CLIENT_ID || state.googleClientId?.trim())
}

function when(iso: string) {
  if (!iso) return ''
  const d = new Date(iso)
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

/** On the welcome screen: a returning person signs in and their data comes down from Drive. */
export function WelcomeSignIn({ state }: { state: AppState }) {
  const sync = useSync()
  if (!canSync(state, sync.available)) return null
  const busy = sync.status === 'syncing'
  return (
    <section className="card stack tight">
      <h2>Already use Health Tracker?</h2>
      <p className="muted small">Sign in with Google to bring your plan, logs and settings over from your other device.</p>
      <button className="secondary with-icon" disabled={busy} onClick={() => void signIn()}>
        <Icon name="download" size={16} /> {busy ? 'Signing in…' : 'Sign in with Google'}
      </button>
      {sync.status === 'idle' && sync.email && <p className="small" role="status">Signed in as {sync.email}. Nothing saved in Drive yet, so set up below and it will be saved there.</p>}
      {sync.error && <p className="small" role="alert">{sync.error}</p>}
    </section>
  )
}

/** Profile → Data: sign in, sync now, sign out. */
export function SyncCard({ state }: { state: AppState }) {
  const sync = useSync()
  if (!sync.available) {
    return (
      <section className="card">
        <h2>Sync across devices</h2>
        <p className="muted small">Google Drive sync works in the web app for now. Use a backup file to move data to or from this app.</p>
      </section>
    )
  }
  if (!canSync(state, true)) return null
  const busy = sync.status === 'syncing'
  const on = sync.status !== 'off'
  return (
    <section className="card stack tight">
      <h2>Sync across devices</h2>
      {on ? (
        <>
          <p className="muted small">
            Signed in as {sync.email || 'your Google account'}.{' '}
            {sync.lastSyncedAt ? `Last synced ${when(sync.lastSyncedAt)}.` : ''} Changes save to your Google Drive a few seconds after you make them.
          </p>
          <button className="primary" disabled={busy} onClick={() => void syncNow()}>{busy ? 'Syncing…' : 'Sync now'}</button>
          <button className="ghost" disabled={busy} onClick={() => { if (confirm('Stop syncing on this device? Your data stays here and in your Google Drive.')) signOut() }}>Sign out</button>
        </>
      ) : (
        <>
          <p className="muted small">Sign in with Google to keep this data in your own Google Drive and open it on any phone or computer. The first time, what’s on this device is saved there.</p>
          <button className="primary" disabled={busy} onClick={() => void signIn()}>{busy ? 'Signing in…' : 'Sign in with Google'}</button>
        </>
      )}
      {sync.status === 'needs-tap' && <p className="small" role="status">Your Google sign-in timed out. Tap Sync now to keep saving.</p>}
      {sync.error && sync.status !== 'needs-tap' && <p className="small" role="alert">{sync.error}</p>}
    </section>
  )
}

/** A small strip under the header when sync needs a tap. */
export function SyncNudge() {
  const sync = useSync()
  if (sync.status !== 'needs-tap' && sync.status !== 'error') return null
  return (
    <button className="sync-nudge" onClick={() => void syncNow()}>
      {sync.status === 'needs-tap' ? 'Tap to keep syncing with Google Drive' : 'Sync with Google Drive failed. Tap to retry'}
    </button>
  )
}

/** Both this device and Drive have data that the other doesn't: the person picks one. */
export function SyncConflict({ state }: { state: AppState }) {
  const sync = useSync()
  if (sync.status !== 'conflict') return null
  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-labelledby="sync-conflict-title">
      <div className="sheet">
        <div className="sheet-head"><h2 id="sync-conflict-title">Which data should we keep?</h2></div>
        <div className="sheet-body stack tight">
          <p className="muted">This device and your Google Drive ({sync.email}) both have Health Tracker data, and they differ. Pick one; the other is replaced.</p>
          <button className="primary" onClick={() => void resolveConflict('drive')}>Use the copy in Google Drive</button>
          <button className="secondary" onClick={() => void resolveConflict('device')}>Keep this device’s data</button>
          <button className="ghost with-icon" onClick={() => void saveBackupFile(`health-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`, exportState(state)).catch(() => {})}>
            <Icon name="download" size={16} /> Not sure? Save a backup of this device first
          </button>
        </div>
      </div>
    </div>
  )
}
