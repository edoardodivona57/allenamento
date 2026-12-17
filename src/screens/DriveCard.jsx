import { useState } from 'react'
import { Cloud, CloudUpload, CloudDownload, FolderClosed, RefreshCw, CircleAlert, CircleCheck, Unlink } from 'lucide-react'
import { useDrive, driveAvailable, startAuth, tokenValid, changeFolder, disconnect, DEFAULT_FOLDER, setDriveStatus } from '../drive.js'
import { restoreFromDrive } from '../driveSync.js'

const timeLabel = (iso) => {
  const d = new Date(iso)
  const today = new Date().toDateString() === d.toDateString()
  return today
    ? `oggi alle ${d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}`
    : d.toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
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
            <strong>Google Drive</strong>
            <p className="muted small">Non ancora attivo: manca la configurazione del collegamento Google.</p>
          </div>
        </div>
      </div>
    )
  }

  const status = (() => {
    if (ds.status === 'syncing') return { ic: RefreshCw, cls: '', text: 'Salvataggio in corso…' }
    if (ds.status === 'reconnect') return { ic: CircleAlert, cls: 'warn', text: 'Accesso a Google scaduto: tocca Ricollega' }
    if (ds.status === 'error') return { ic: CircleAlert, cls: 'warn', text: ds.error || 'Salvataggio non riuscito' }
    if (ds.status === 'pending') return { ic: RefreshCw, cls: '', text: 'Modifiche da salvare · alla prossima apertura dell\'app' }
    if (ds.lastSyncAt) return { ic: CircleCheck, cls: 'ok', text: `Aggiornato ${timeLabel(ds.lastSyncAt)}` }
    return { ic: RefreshCw, cls: '', text: 'Primo salvataggio alla prossima modifica' }
  })()

  const saveFolder = async () => {
    setEditing(false)
    if (!folder.trim() || folder.trim() === ds.folderName) return
    if (!tokenValid()) return startAuth({ type: 'folder', folderName: folder })
    try {
      await changeFolder(folder)
    } catch {
      setDriveStatus({ status: 'error', error: 'Non riesco a cambiare cartella. Riprova.' })
    }
  }

  return (
    <div className="backup-card drive-card">
      <div className="backup-head">
        <span className={`backup-ic ${connected ? 'drive-on' : ''}`}><Cloud size={20} strokeWidth={2} aria-hidden /></span>
        <div>
          <strong>Google Drive</strong>
          <p className="muted small">
            {connected
              ? `Collegato${ds.email ? ` · ${ds.email}` : ''}`
              : 'Salva il backup in una cartella del tuo Drive, aggiornato da solo a ogni modifica.'}
          </p>
        </div>
      </div>

      {!connected && (
        <>
          <label className="field">
            Cartella su Drive
            <input value={folder} onChange={(e) => setFolder(e.target.value)} placeholder={DEFAULT_FOLDER} />
          </label>
          <button className="btn primary wide" onClick={() => startAuth({ type: 'connect', folderName: folder })}>
            <CloudUpload size={17} strokeWidth={2.2} aria-hidden /> Collega Google Drive
          </button>
          <p className="muted small drive-note">
            Se la cartella non esiste la creo io. Gym Bro vede solo i file che crea, non il resto del tuo Drive.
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
                  <span className="muted small">Il mio Drive ›</span> <b>{ds.folderName}</b>
                </div>
                <div className="muted small">gym-bro-backup.json</div>
              </div>
            )}
            {!editing && (
              <button className="link-btn small" onClick={() => setEditing(true)}>
                Cambia
              </button>
            )}
          </div>
          <div className={`drive-status small ${status.cls}`}>
            <status.ic size={15} strokeWidth={2.2} aria-hidden /> {status.text}
          </div>
          <div className="backup-actions">
            {ds.status === 'reconnect' || ds.status === 'pending' || ds.status === 'error' ? (
              <button className="btn small primary" onClick={() => startAuth({ type: 'sync' })}>
                <RefreshCw size={16} strokeWidth={2.2} aria-hidden /> {ds.status === 'reconnect' ? 'Ricollega' : 'Salva ora'}
              </button>
            ) : (
              <button className="btn small" onClick={() => (tokenValid() ? setDriveStatus({ syncedHash: null }) : startAuth({ type: 'sync' }))}>
                <RefreshCw size={16} strokeWidth={2.2} aria-hidden /> Salva ora
              </button>
            )}
            <button className="btn small" onClick={() => restoreFromDrive(data, setData)}>
              <CloudDownload size={16} strokeWidth={2.2} aria-hidden /> Ripristina
            </button>
          </div>
          <button
            className="link-btn small drive-unlink"
            onClick={() => confirm('Scollegare Google Drive? Il file su Drive resta, ma non verrà più aggiornato.') && disconnect()}
          >
            <Unlink size={14} strokeWidth={2.2} aria-hidden /> Scollega
          </button>
        </>
      )}
    </div>
  )
}
