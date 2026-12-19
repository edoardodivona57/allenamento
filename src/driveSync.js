import { tr, locale, fmtDate } from './i18n.js'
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
  listRevisions,
  downloadRevision,
} from './drive.js'
import { backupPayload, isEmptyData, parseBackup, backupSummary } from './store.js'

const fmt = (iso) => fmtDate(iso, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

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
    // conflitto: aspetto la scelta della persona, non salvo da solo
    if (!s.folderId || empty || s.syncedHash === hash || s.status === 'syncing' || s.status === 'conflict') return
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
      if (!s.folderId || empty || s.syncedHash === hash || s.status === 'conflict') return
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
    if (!file) return alert(tr('Su Google Drive non c\'è ancora un backup di Gym Bro.', 'There\'s no Gym Bro backup on Google Drive yet.'))
    const backup = parseBackup(await downloadBackup(file.id))
    if (!backup) return alert(tr('Il file su Drive non è leggibile.', 'The file on Drive can\'t be read.'))
    const msg = tr('Ripristinare il backup di Google Drive del {0}?\n\nContiene {1}.', 'Restore the Google Drive backup from {0}?\n\nIt contains {1}.', [fmt(file.modifiedTime), backupSummary(backup)])
    const ok = isEmptyData(data) && !askFirst ? true : confirm(msg + (isEmptyData(data) ? '' : tr('\n\nTutti i dati attuali su questo telefono verranno sostituiti.', '\n\nAll current data on this phone will be replaced.')))
    if (!ok) return
    await adoptBackup(file)
    setData({ ...backup, settings: { ...(backup.settings || {}), welcomePending: false } })
    alert(tr('Dati ripristinati da Google Drive: {0}.', 'Data restored from Google Drive: {0}.', [backupSummary(backup)]))
  } catch (e) {
    if (e.code === 401) return startAuth({ type: 'restore' })
    alert(tr('Non riesco a leggere Google Drive. Controlla la connessione e riprova.', 'I can\'t read Google Drive. Check your connection and try again.'))
  }
}

// Versioni precedenti del backup su Drive (per tornare a un momento preciso)
export async function loadRevisions() {
  if (!tokenValid()) return startAuth({ type: 'sync' })
  // raggruppo per ora: ogni modifica crea una versione, ne mostro una per ora (la più recente)
  const seen = new Set()
  return (await listRevisions()).filter((r) => {
    const k = r.modifiedTime.slice(0, 13)
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}
export async function restoreRevision(rev, setData) {
  try {
    const backup = parseBackup(await downloadRevision(rev.id))
    if (!backup) return alert(tr('Questa versione non è leggibile.', 'This version can\'t be read.'))
    if (!confirm(tr('Ripristinare la versione del {0}?\n\nContiene {1}.\n\nI dati attuali di questo telefono verranno sostituiti (restano comunque tra le versioni su Drive).', 'Restore the version from {0}?\n\nIt contains {1}.\n\nThe current data on this phone will be replaced (they stay among the versions on Drive anyway).', [fmt(rev.modifiedTime), backupSummary(backup)]))) return
    setDriveStatus({ force: true, syncedHash: null, status: 'pending' })
    setData({ ...backup, settings: { ...(backup.settings || {}), welcomePending: false } })
    alert(tr('Versione ripristinata: {0}.', 'Version restored: {0}.', [backupSummary(backup)]))
  } catch (e) {
    if (e.code === 401) return startAuth({ type: 'sync' })
    alert(tr('Non riesco a leggere Google Drive. Controlla la connessione e riprova.', 'I can\'t read Google Drive. Check your connection and try again.'))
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
        if (confirm(tr('Nella cartella c\'è già un backup del {0} ({1}).\n\nRipristinarlo su questo telefono?', 'There\'s already a backup from {0} in the folder ({1}).\n\nRestore it on this phone?', [when, backupSummary(backup)]))) {
          setData({ ...backup, settings: { ...(backup.settings || {}), welcomePending: false } })
        }
        return
      }
      const replace = confirm(
        tr('Nella cartella c\'è già un backup del {0} ({1}).\n\nOK: lo sostituisco con i dati di questo telefono.\nAnnulla: ripristino quel backup qui.', 'There\'s already a backup from {0} in the folder ({1}).\n\nOK: I replace it with this phone\'s data.\nCancel: I restore that backup here.', [when, backupSummary(backup)]),
      )
      if (!replace && confirm(tr('Ripristinare il backup di Drive? I dati attuali di questo telefono verranno sostituiti.', 'Restore the Drive backup? The current data on this phone will be replaced.'))) {
        setData({ ...backup, settings: { ...(backup.settings || {}), welcomePending: false } })
      }
    }
  } catch (e) {
    setDriveStatus({ status: 'error', error: e.code === 401 ? tr('Accesso scaduto: ricollega Google Drive.', 'Access expired: reconnect Google Drive.') : tr('Operazione su Drive non riuscita.', 'Drive operation failed.') })
  }
}
