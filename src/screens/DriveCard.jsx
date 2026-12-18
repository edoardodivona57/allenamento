import { tr, locale } from '../i18n.js'
import { useState } from 'react'
import { Cloud, CloudUpload, CloudDownload, FolderClosed, RefreshCw, CircleAlert, CircleCheck, Unlink } from 'lucide-react'
import { useDrive, driveAvailable, startAuth, tokenValid, changeFolder, disconnect, DEFAULT_FOLDER, setDriveStatus } from '../drive.js'
import { restoreFromDrive } from '../driveSync.js'

const timeLabel = (iso) => {
  const d = new Date(iso)
  const today = new Date().toDateString() === d.toDateString()
  return today
    ? tr('oggi alle {0}', 'today at {0}', [d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })])
    : d.toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export default function DriveCard({ data, setData }) {
  const ds = useDrive()
  const [folder, setFolder] = useState(ds.folderName || DEFAULT_FOLDER)
  const [editing, setEditing] = useState(false)
  const connected = !!ds.folderId

  if (!driveAvailable()) {
    return (
      <div className="backup-card">
        <div className="backup-head">
          <span className="backup-ic"><Cloud size={20} strokeWidth={2} aria-hidden /></span>
          <div>
            <strong>{tr('Google Drive', 'Google Drive')}</strong>
            <p className="muted small">{tr('Non ancora attivo: manca la configurazione del collegamento Google.', 'Not active yet: the Google connection isn\'t configured.')}</p>
          </div>
        </div>
      </div>
    )
  }

  const status = (() => {
    if (ds.status === 'syncing') return { ic: RefreshCw, cls: '', text: tr('Salvataggio in corso…', 'Saving…') }
    if (ds.status === 'reconnect') return { ic: CircleAlert, cls: 'warn', text: tr('Accesso a Google scaduto: tocca Ricollega', 'Google access expired: tap Reconnect') }
    if (ds.status === 'error') return { ic: CircleAlert, cls: 'warn', text: ds.error || tr('Salvataggio non riuscito', 'Save failed') }
    if (ds.status === 'pending') return { ic: RefreshCw, cls: '', text: tr('Modifiche da salvare · alla prossima apertura dell\'app', 'Changes to save · next time you open the app') }
    if (ds.lastSyncAt) return { ic: CircleCheck, cls: 'ok', text: tr('Aggiornato {0}', 'Updated {0}', [timeLabel(ds.lastSyncAt)]) }
    return { ic: RefreshCw, cls: '', text: tr('Primo salvataggio alla prossima modifica', 'First save on the next change') }
  })()

  const saveFolder = async () => {
    setEditing(false)
    if (!folder.trim() || folder.trim() === ds.folderName) return
    if (!tokenValid()) return startAuth({ type: 'folder', folderName: folder })
    try {
      await changeFolder(folder)
    } catch {
      setDriveStatus({ status: 'error', error: tr('Non riesco a cambiare cartella. Riprova.', 'Can\'t change folder. Try again.') })
    }
  }

  return (
    <div className="backup-card drive-card">
      <div className="backup-head">
        <span className={`backup-ic ${connected ? 'drive-on' : ''}`}><Cloud size={20} strokeWidth={2} aria-hidden /></span>
        <div>
          <strong>{tr('Google Drive', 'Google Drive')}</strong>
          <p className="muted small">
            {connected
              ? tr('Collegato{0}', 'Connected{0}', [ds.email ? ` · ${ds.email}` : ''])
              : tr('Salva il backup in una cartella del tuo Drive, aggiornato da solo a ogni modifica.', 'Save the backup to a folder in your Drive, updated automatically on every change.')}
          </p>
        </div>
      </div>

      {!connected && (
        <>
          <label className="field">
            {tr('Cartella su Drive', 'Folder on Drive')}
            <input value={folder} onChange={(e) => setFolder(e.target.value)} placeholder={DEFAULT_FOLDER} />
          </label>
          <button className="btn primary wide" onClick={() => startAuth({ type: 'connect', folderName: folder })}>
            <CloudUpload size={17} strokeWidth={2.2} aria-hidden /> {tr('Collega Google Drive', 'Connect Google Drive')}
          </button>
          <p className="muted small drive-note">
            {tr('Se la cartella non esiste la creo io. Gym Bro vede solo i file che crea, non il resto del tuo Drive.', 'If the folder doesn\'t exist I\'ll create it. Gym Bro only sees the files it creates, not the rest of your Drive.')}
          </p>
        </>
      )}

      {connected && (
        <>
          <div className="drive-folder">
            <FolderClosed size={18} strokeWidth={2} aria-hidden />
            {editing ? (
              <input
                autoFocus
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
                onBlur={saveFolder}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              />
            ) : (
              <div className="drive-path">
                <div>
                  <span className="muted small">{tr('Il mio Drive ›', 'My Drive ›')}</span> <b>{ds.folderName}</b>
                </div>
                <div className="muted small">gym-bro-backup.json</div>
              </div>
            )}
            {!editing && (
              <button className="link-btn small" onClick={() => setEditing(true)}>
                {tr('Cambia', 'Change')}
              </button>
            )}
          </div>
          <div className={`drive-status small ${status.cls}`}>
            <status.ic size={15} strokeWidth={2.2} aria-hidden /> {status.text}
          </div>
          <div className="backup-actions">
            {ds.status === 'reconnect' || ds.status === 'pending' || ds.status === 'error' ? (
              <button className="btn small primary" onClick={() => startAuth({ type: 'sync' })}>
                <RefreshCw size={16} strokeWidth={2.2} aria-hidden /> {ds.status === 'reconnect' ? tr('Ricollega', 'Reconnect') : tr('Salva ora', 'Save now')}
              </button>
            ) : (
              <button className="btn small" onClick={() => (tokenValid() ? setDriveStatus({ syncedHash: null }) : startAuth({ type: 'sync' }))}>
                <RefreshCw size={16} strokeWidth={2.2} aria-hidden /> {tr('Salva ora', 'Save now')}
              </button>
            )}
            <button className="btn small" onClick={() => restoreFromDrive(data, setData)}>
              <CloudDownload size={16} strokeWidth={2.2} aria-hidden /> {tr('Ripristina', 'Restore')}
            </button>
          </div>
          <button
            className="link-btn small drive-unlink"
            onClick={() => confirm(tr('Scollegare Google Drive? Il file su Drive resta, ma non verrà più aggiornato.', 'Disconnect Google Drive? The file on Drive stays, but it won\'t be updated anymore.')) && disconnect()}
          >
            <Unlink size={14} strokeWidth={2.2} aria-hidden /> {tr('Scollega', 'Disconnect')}
          </button>
        </>
      )}
    </div>
  )
}
