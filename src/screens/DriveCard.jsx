import { tr, locale, fmtDate } from '../i18n.js'
import { useState } from 'react'
import { Cloud, CloudUpload, CloudDownload, FolderClosed, RefreshCw, CircleAlert, CircleCheck, Unlink } from 'lucide-react'
import { useDrive, driveAvailable, startAuth, tokenValid, changeFolder, disconnect, DEFAULT_FOLDER, setDriveStatus } from '../drive.js'
import { restoreFromDrive, loadRevisions, restoreRevision } from '../driveSync.js'

const timeLabel = (iso) => {
  const d = new Date(iso)
  const today = new Date().toDateString() === d.toDateString()
  return today
    ? tr('oggi alle {0}', 'today at {0}', [fmtDate(d, { hour: '2-digit', minute: '2-digit' })])
    : fmtDate(d, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export default function DriveCard({ data, setData }) {
  const ds = useDrive()
  const [folder, setFolder] = useState(ds.folderName || DEFAULT_FOLDER)
  const [editing, setEditing] = useState(false)
  const [revs, setRevs] = useState(null) // null = chiuso, 'loading', [] = elenco
  const toggleRevs = async () => {
    if (revs) return setRevs(null)
    setRevs('loading')
    try {
      const list = await loadRevisions()
      setRevs(Array.isArray(list) ? list : null)
    } catch {
      setRevs(null)
      alert(tr('Non riesco a leggere Google Drive. Controlla la connessione e riprova.', 'I can\'t read Google Drive. Check your connection and try again.'))
    }
  }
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
    if (ds.status === 'conflict')
      return { ic: CircleAlert, cls: 'warn', text: tr('Il backup su Drive è stato modificato {0} da un altro dispositivo. Non l\'ho sovrascritto: scegli quale versione tenere.', 'The Drive backup was changed {0} from another device. I didn\'t overwrite it: choose which version to keep.', [ds.remoteModified ? timeLabel(ds.remoteModified) : '']) }
    if (ds.status === 'otherAccount')
      return { ic: CircleAlert, cls: 'warn', text: tr('Sei collegato a Google con {0}, ma il backup è di {1}: non salvo finché non ricolleghi l\'account giusto.', 'You\'re signed in to Google as {0}, but the backup belongs to {1}: I won\'t save until you reconnect the right account.', [ds.otherEmail, ds.email]) }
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
            {ds.status === 'conflict' ? (
              <>
                <button className="btn small primary" onClick={() => restoreFromDrive(data, setData)}>
                  <CloudDownload size={16} strokeWidth={2.2} aria-hidden /> {tr('Usa quello di Drive', 'Use the Drive one')}
                </button>
                <button
                  className="btn small"
                  onClick={() =>
                    confirm(tr('Sovrascrivere il backup su Drive con i dati di questo telefono? La versione su Drive resta comunque tra le versioni precedenti del file per 30 giorni.', 'Overwrite the Drive backup with this phone\'s data? The Drive version stays among the file\'s previous versions for 30 days anyway.')) &&
                    setDriveStatus({ force: true, syncedHash: null, status: 'pending' })
                  }
                >
                  <CloudUpload size={16} strokeWidth={2.2} aria-hidden /> {tr('Tieni questo telefono', 'Keep this phone')}
                </button>
              </>
            ) : ds.status === 'otherAccount' ? (
              <button className="btn small primary" onClick={() => startAuth({ type: 'sync' })}>
                <RefreshCw size={16} strokeWidth={2.2} aria-hidden /> {tr('Ricollega {0}', 'Reconnect {0}', [ds.email])}
              </button>
            ) : ds.status === 'reconnect' || ds.status === 'pending' || ds.status === 'error' ? (
              <button className="btn small primary" onClick={() => startAuth({ type: 'sync' })}>
                <RefreshCw size={16} strokeWidth={2.2} aria-hidden /> {ds.status === 'reconnect' ? tr('Ricollega', 'Reconnect') : tr('Salva ora', 'Save now')}
              </button>
            ) : (
              <button className="btn small" onClick={() => (tokenValid() ? setDriveStatus({ syncedHash: null }) : startAuth({ type: 'sync' }))}>
                <RefreshCw size={16} strokeWidth={2.2} aria-hidden /> {tr('Salva ora', 'Save now')}
              </button>
            )}
            {ds.status !== 'conflict' && (
              <button className="btn small" onClick={() => restoreFromDrive(data, setData)}>
                <CloudDownload size={16} strokeWidth={2.2} aria-hidden /> {tr('Ripristina', 'Restore')}
              </button>
            )}
          </div>
          {ds.fileId && (
            <button className="link-btn small" onClick={toggleRevs}>
              {revs ? tr('Nascondi versioni', 'Hide versions') : tr('Versioni precedenti su Drive', 'Previous versions on Drive')}
            </button>
          )}
          {revs === 'loading' && <p className="muted small">{tr('Carico le versioni…', 'Loading versions…')}</p>}
          {Array.isArray(revs) && (
            <div className="snap-list">
              {revs.length === 0 && <p className="muted small">{tr('Nessuna versione precedente.', 'No previous versions.')}</p>}
              {revs.slice(0, 40).map((r, i) => (
                <div key={r.id} className="snap-row">
                  <span className="small">
                    <strong>{timeLabel(r.modifiedTime)}</strong>
                    {i === 0 && <span className="muted"> · {tr('attuale', 'current')}</span>}
                  </span>
                  {i > 0 && (
                    <button className="btn small" onClick={() => restoreRevision(r, setData)}>
                      {tr('Ripristina', 'Restore')}
                    </button>
                  )}
                </div>
              ))}
              <p className="muted small">{tr('Ne vedi una per ogni ora in cui hai fatto modifiche. Le più recenti restano 30 giorni, e Gym Bro conserva anche la prima di ogni giorno.', 'You see one for each hour in which you made changes. Recent ones stay for 30 days, and Gym Bro also keeps the first one of each day.')}</p>
            </div>
          )}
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
