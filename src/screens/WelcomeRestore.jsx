import { DatabaseBackup, FolderOpen, History as HistoryIc, CloudDownload } from 'lucide-react'
import { driveAvailable } from '../drive.js'
import { restoreFromDrive } from '../driveSync.js'
import { useEffect, useRef, useState } from 'react'
import { listSnapshots } from '../autoBackup.js'
import { parseBackup, backupSummary } from '../store.js'

// Mostrata quando l'app si apre senza dati su questo dispositivo.
// Su iPhone ogni icona sulla Home e Safari hanno memorie separate: un'icona nuova parte vuota.
export default function WelcomeRestore({ data, setData, onClose }) {
  const fileInput = useRef(null)
  const [snap, setSnap] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    listSnapshots().then((s) => setSnap(s.find((x) => (x.data?.history || []).length || (x.data?.programs || []).length) || null))
  }, [])

  const restore = (backup) => {
    setData({ ...backup, settings: { ...(backup.settings || {}), welcomePending: false } })
    alert(`Dati ripristinati: ${backupSummary(backup)}.`)
  }
  const fromFile = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    const backup = parseBackup(await file.text())
    if (!backup) return setError('Questo file non è un backup di Gym Bro. Scegli gym-bro-backup.json.')
    restore(backup)
  }

  return (
    <div className="sheet-backdrop">
      <div className="sheet welcome-sheet">
        <div className="grabber" />
        <span className="welcome-ic"><DatabaseBackup size={26} strokeWidth={2} aria-hidden /></span>
        <h2>Benvenuto in Gym Bro</h2>
        <p className="muted">
          Su questo dispositivo non ci sono dati. Se hai già usato Gym Bro, ripristina il tuo backup per ritrovare programmi e
          allenamenti.
        </p>

        {snap && (
          <button className="btn primary wide" onClick={() => restore(parseBackup(JSON.stringify(snap.data)))}>
            <HistoryIc size={17} strokeWidth={2.2} aria-hidden /> Ripristina la copia automatica
          </button>
        )}
        {driveAvailable() && (
          <button className={`btn wide ${snap ? '' : 'primary'}`} onClick={() => restoreFromDrive(data, setData, { askFirst: false })}>
            <CloudDownload size={17} strokeWidth={2.2} aria-hidden /> Ripristina da Google Drive
          </button>
        )}
        <button className={`btn wide ${snap || driveAvailable() ? '' : 'primary'}`} onClick={() => fileInput.current.click()}>
          <FolderOpen size={17} strokeWidth={2.2} aria-hidden /> Ripristina da file
        </button>
        <input ref={fileInput} type="file" hidden onChange={fromFile} />
        {error && <p className="small danger-text">{error}</p>}
        <p className="muted small">
          Il file si chiama gym-bro-backup.json: di solito è in File › Sul mio iPhone › Gym Bro, oppure in File › Download.
        </p>

        <div className="welcome-tip small">
          <b>Importante su iPhone:</b> Safari e ogni icona sulla Home hanno una memoria separata. Usa sempre la stessa icona e non
          eliminarla: eliminandola si cancellano anche i dati. Per passare i dati da Safari all'app, in Safari fai Storico › Esporta
          e poi qui Ripristina da file.
        </div>

        <button className="btn ghost wide" onClick={onClose}>
          Inizia da zero
        </button>
      </div>
    </div>
  )
}
