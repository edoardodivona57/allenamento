import { CloudUpload, Lock, Share, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { encodeProgram, shareUrl, programFile } from '../share.js'
import { InfoBtn, InfoSheet } from './Analysis.jsx'
import { useDrive, driveAvailable, uploadSharedFile, startAuth } from '../drive.js'

export default function ShareSheet({ program, onClose }) {
  const [url, setUrl] = useState('')
  const [status, setStatus] = useState('')
  const ds = useDrive()
  const [info, setInfo] = useState(null)
  const [drive, setDrive] = useState({ state: 'idle' }) // idle | saving | done | auth | error

  useEffect(() => {
    encodeProgram(program).then((code) => setUrl(shareUrl(code)))
  }, [program])

  const text = `Ti condivido la mia scheda "${program.name}". Aprila con l'app Gym Bro:`

  const shareLink = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: program.name, text, url })
        return
      } catch (e) {
        if (e.name === 'AbortError') return
      }
    }
    copy()
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setStatus('Link copiato')
    } catch {
      setStatus('Copia non riuscita: tieni premuto sul link qui sotto per copiarlo.')
    }
  }
  const shareAny = async (link, title) => {
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url: link })
        return
      } catch (e) {
        if (e.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(link)
      setStatus('Link copiato')
    } catch {
      setStatus('Copia non riuscita: tieni premuto sul link per copiarlo.')
    }
  }
  const saveToDrive = async () => {
    setDrive({ state: 'saving' })
    try {
      setDrive({
        state: 'done',
        ...(await uploadSharedFile(programFile(program))),
      })
    } catch (e) {
      if (e.code === 401) setDrive({ state: 'auth' })
      else
        setDrive({
          state: 'error',
          error: navigator.onLine === false ? 'Nessuna connessione: riprova quando sei online.' : 'Salvataggio su Drive non riuscito. Riprova.',
        })
    }
  }

  const shareFile = async () => {
    const file = programFile(program)
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: program.name })
        return
      } catch (e) {
        if (e.name === 'AbortError') return
      }
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(file)
    a.download = file.name
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const exCount = program.days.reduce((n, d) => n + d.exercises.length, 0)

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose}>
        <div className="sheet" onClick={(e) => e.stopPropagation()}>
          <div className="grabber" />
          <div className="sheet-head">
            <h2>Condividi scheda</h2>
            <button className="icon-btn" onClick={onClose} aria-label="Chiudi">
              <X size={20} strokeWidth={2.2} aria-hidden />
            </button>
          </div>
          <div className="card">
            <strong>{program.name}</strong>
            <span className="muted small">
              {program.days.length} giorni · {exCount} esercizi
            </span>
            <span className="small share-note">
              <Lock size={14} strokeWidth={2.2} aria-hidden /> Condividi solo la struttura della scheda: giorni, esercizi, serie, reps, recuperi e note. Pesi,
              storico e profilo restano sul tuo telefono.
            </span>
          </div>
          <button className="btn primary wide" disabled={!url} onClick={shareLink}>
            <Share size={17} strokeWidth={2.2} aria-hidden /> Condividi link
          </button>
          <div className="row">
            <button className="btn grow" disabled={!url} onClick={copy}>
              Copia link
            </button>
            <button className="btn grow" onClick={shareFile}>
              Invia come file
            </button>
          </div>
          {driveAvailable() && (
            <div className="card drive-share">
              <div className="eyebrow head-with-info">
                Google Drive <InfoBtn k="coachDrive" onInfo={setInfo} />
              </div>
              {!ds.folderId ? (
                <span className="small muted">Collega Google Drive dal Profilo per salvare la scheda sul tuo Drive e condividerla con un link.</span>
              ) : drive.state === 'done' ? (
                <>
                  <span className="small">
                    Salvata in <b>{drive.folderName}</b> come <b>{drive.name}</b>. Chi ha il link può aprirla e importarla in Gym Bro.
                  </span>
                  <p className="share-url">{drive.url}</p>
                  <button className="btn primary wide" onClick={() => shareAny(drive.url, program.name)}>
                    <Share size={17} strokeWidth={2.2} aria-hidden /> Condividi link Drive
                  </button>
                </>
              ) : drive.state === 'auth' ? (
                <>
                  <span className="small">L'accesso a Google è scaduto: ricollegati e poi tocca di nuovo "Salva su Drive".</span>
                  <button className="btn wide" onClick={() => startAuth({ type: 'sync' })}>
                    Ricollega Google
                  </button>
                </>
              ) : (
                <>
                  <span className="small muted">
                    Salva la scheda nella cartella <b>{ds.folderName}</b> del tuo Drive, visibile a chiunque abbia il link.
                  </span>
                  <button className="btn wide" disabled={drive.state === 'saving'} onClick={saveToDrive}>
                    <CloudUpload size={17} strokeWidth={2.2} aria-hidden /> {drive.state === 'saving' ? 'Salvo su Drive…' : 'Salva su Drive'}
                  </button>
                  {drive.error && <p className="error-text">{drive.error}</p>}
                </>
              )}
            </div>
          )}
          {status && <p className="muted small">{status}</p>}
          <p className="muted small">
            Chi lo riceve lo apre e tocca "Aggiungi ai miei programmi". Se usa l'app dalla schermata Home, può anche incollare il link in Programmi → Importa.
          </p>
          {url && <p className="share-url">{url}</p>}
        </div>
      </div>
      {info && <InfoSheet k={info} onClose={() => setInfo(null)} />}
    </>
  )
}
