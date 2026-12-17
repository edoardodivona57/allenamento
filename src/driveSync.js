import { useEffect, useMemo, useRef } from 'react'
import {
  useDrive,
  driveState,
  tokenValid,
  uploadBackup,
  hashOf,
  setDriveStatus,
  silentRenew,
  silentRenewAllowed,
  linkFolder,
  changeFolder,
  findAnyBackup,
  downloadBackup,
  adoptBackup,
  startAuth,
} from './drive.js'
import { backupPayload, isEmptyData, parseBackup, backupSummary } from './store.js'

const fmt = (iso) => new Date(iso).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

// Salvataggio automatico su Drive: 3 s dopo l'ultima modifica, se la cartella è collegata
export function useDriveSync(data) {
  const ds = useDrive()
  const empty = isEmptyData(data)
  const hash = useMemo(() => hashOf(JSON.stringify(data)), [data])
  const latest = useRef({ data, hash, empty })
  latest.current = { data, hash, empty }

  const flush = () => {
    const s = driveState()
    const { data, hash, empty } = latest.current
    // mai sovrascrivere il backup su Drive con un telefono vuoto
    if (!s.folderId || empty || s.syncedHash === hash || s.status === 'syncing') return
    if (tokenValid()) uploadBackup(JSON.stringify(backupPayload(data)), hash)
    else if (s.status !== 'reconnect' && s.status !== 'pending') setDriveStatus({ status: 'pending' })
  }

  useEffect(() => {
    if (!ds.folderId) return
    const t = setTimeout(flush, 3000)
    return () => clearTimeout(t)
  }, [hash, ds.folderId, ds.syncedHash]) // eslint-disable-line react-hooks/exhaustive-deps

  // All'apertura e al ritorno nell'app: salva le modifiche in attesa, rinnovando l'accesso se è scaduto
  useEffect(() => {
    const check = () => {
      const s = driveState()
      const { hash, empty } = latest.current
      if (!s.folderId || empty || s.syncedHash === hash) return
      if (tokenValid()) return flush()
      if (s.status === 'reconnect' || !navigator.onLine) return
      // non interrompo un allenamento in corso: salvo alla prossima apertura
      if (window.__gymBroView?.name === 'session') return
      if (silentRenewAllowed()) silentRenew()
    }
    const t = setTimeout(check, 1500)
    const onVis = () => document.visibilityState === 'visible' && setTimeout(check, 800)
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('online', check)
    return () => {
      clearTimeout(t)
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('online', check)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
}

// Ripristino da Drive (cerca gym-bro-backup.json creato da Gym Bro, anche da un altro telefono)
export async function restoreFromDrive(data, setData, { askFirst = true } = {}) {
  if (!tokenValid()) return startAuth({ type: 'restore' })
  try {
    const file = await findAnyBackup()
    if (!file) return alert('Su Google Drive non c\'è ancora un backup di Gym Bro.')
    const backup = parseBackup(await downloadBackup(file.id))
    if (!backup) return alert('Il file su Drive non è leggibile.')
    const msg = `Ripristinare il backup di Google Drive del ${fmt(file.modifiedTime)}?\n\nContiene ${backupSummary(backup)}.`
    const ok = isEmptyData(data) && !askFirst ? true : confirm(msg + (isEmptyData(data) ? '' : '\n\nTutti i dati attuali su questo telefono verranno sostituiti.'))
    if (!ok) return
    await adoptBackup(file)
    setData({ ...backup, settings: { ...(backup.settings || {}), welcomePending: false } })
    alert(`Dati ripristinati da Google Drive: ${backupSummary(backup)}.`)
  } catch (e) {
    if (e.code === 401) return startAuth({ type: 'restore' })
    alert('Non riesco a leggere Google Drive. Controlla la connessione e riprova.')
  }
}

// Completa l'azione iniziata prima del login Google
export async function runDriveIntent(intent, data, setData) {
  try {
    if (intent.type === 'restore') return restoreFromDrive(data, setData)
    if (intent.type === 'folder') return changeFolder(intent.folderName)
    if (intent.type === 'connect') {
      const existing = await linkFolder(intent.folderName)
      if (!existing) return
      const backup = parseBackup(await downloadBackup(existing.id))
      if (!backup) return
      const when = fmt(existing.modifiedTime)
      if (isEmptyData(data)) {
        if (confirm(`Nella cartella c'è già un backup del ${when} (${backupSummary(backup)}).\n\nRipristinarlo su questo telefono?`)) {
          setData({ ...backup, settings: { ...(backup.settings || {}), welcomePending: false } })
        }
        return
      }
      const replace = confirm(
        `Nella cartella c'è già un backup del ${when} (${backupSummary(backup)}).\n\nOK: lo sostituisco con i dati di questo telefono.\nAnnulla: ripristino quel backup qui.`,
      )
      if (!replace && confirm('Ripristinare il backup di Drive? I dati attuali di questo telefono verranno sostituiti.')) {
        setData({ ...backup, settings: { ...(backup.settings || {}), welcomePending: false } })
      }
    }
  } catch (e) {
    setDriveStatus({ status: 'error', error: e.code === 401 ? 'Accesso scaduto: ricollega Google Drive.' : 'Operazione su Drive non riuscita.' })
  }
}
