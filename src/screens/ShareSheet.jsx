import { Link2, Lock, Share, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { encodeProgram, shareUrl, programFile } from '../share.js'
import { InfoBtn, InfoSheet } from './Analysis.jsx'
import { useDrive, driveAvailable, uploadSharedFile, startAuth, hashOf } from '../drive.js'

// Link corti già creati: { [programId]: { id, hash } }, così non ricarico la stessa scheda su Drive a ogni condivisione
const LINKS_KEY = 'gym-bro-share-links'
const readLinks = () => {
  try {
    return JSON.parse(localStorage.getItem(LINKS_KEY)) || {}
  } catch {
    return {}
  }
}

export default function ShareSheet({ program, onClose }) {
  const ds = useDrive()
  const useShort = driveAvailable() && !!ds.folderId
  const [longUrl, setLongUrl] = useState('')
  const [short, setShort] = useState({ state: 'idle' }) // idle | making | ready | auth | error
  const [status, setStatus] = useState('')
  const [info, setInfo] = useState(null)

  useEffect(() => {
    encodeProgram(program).then((code) => setLongUrl(shareUrl(code)))
  }, [program])

  const text = `Ti condivido la mia scheda "${program.name}". Aprila con l'app Gym Bro:`

  // Link corto: la scheda va in un file pubblico nella cartella Gym Bro del tuo Drive, il link contiene solo il suo id
  const getShortUrl = async () => {
    if (short.state === 'ready') return short.url
    const file = programFile(program)
    const hash = hashOf(await file.text())
    const saved = readLinks()[program.id]
    let id = saved?.hash === hash ? saved.id : null
    if (!id) {
      setShort({ state: 'making' })
      try {
        id = (await uploadSharedFile(file)).id
      } catch (e) {
        if (e.code === 401) setShort({ state: 'auth' })
        else setShort({ state: 'error', error: navigator.onLine === false ? 'Nessuna connessione: riprova quando sei online.' : 'Non sono riuscito a creare il link corto. Riprova.' })
        return null
      }
      localStorage.setItem(LINKS_KEY, JSON.stringify({ ...readLinks(), [program.id]: { id, hash } }))
    }
    const url = shareUrl('d' + id)
    setShort({ state: 'ready', url })
    return url
  }
  const linkToShare = async () => (useShort ? getShortUrl() : longUrl)

  const shareLink = async () => {
    const url = await linkToShare()
    if (!url) return
    if (navigator.share) {
      try {
        await navigator.share({ title: program.name, text, url })
        return
      } catch (e) {
        if (e.name === 'AbortError') return
      }
    }
    copyText(url)
  }
  const copy = async () => {
    const url = await linkToShare()
    if (url) copyText(url)
  }
  const copyText = async (url) => {
    try {
      await navigator.clipboard.writeText(url)
      setStatus('Link copiato')
    } catch {
      setStatus('Copia non riuscita: tieni premuto sul link qui sotto per copiarlo.')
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
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 60000) // subito dopo il clic Safari può perdere il download
  }

  const exCount = program.days.reduce((n, d) => n + d.exercises.length, 0)
  const busy = short.state === 'making'
  const shownUrl = useShort ? short.url : longUrl

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose}>
        <div className="sheet" onClick={(e) => e.stopPropagation()}>
          <div className="grabber" />
          <div className="sheet-head">
            <h2 className="head-with-info">
              Condividi scheda <InfoBtn k="coachDrive" onInfo={setInfo} />
            </h2>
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
          <button className="btn primary wide" disabled={busy || (!useShort && !longUrl)} onClick={shareLink}>
            <Share size={17} strokeWidth={2.2} aria-hidden /> {busy ? 'Preparo il link…' : 'Condividi link'}
          </button>
          <div className="row">
            <button className="btn grow" disabled={busy || (!useShort && !longUrl)} onClick={copy}>
              Copia link
            </button>
            <button className="btn grow" onClick={shareFile}>
              Invia come file
            </button>
          </div>
          {status && <p className="muted small">{status}</p>}
          {short.state === 'auth' && (
            <div className="card hint-card">
              <span className="small">L'accesso a Google è scaduto: ricollegati e poi tocca di nuovo "Condividi link".</span>
              <button className="btn small" onClick={() => startAuth({ type: 'sync' })}>
                Ricollega Google
              </button>
            </div>
          )}
          {short.error && <p className="error-text">{short.error}</p>}
          <p className="muted small share-short-note">
            <Link2 size={14} strokeWidth={2.2} aria-hidden />
            {useShort
              ? ` Link corto: la scheda viene salvata nella cartella ${ds.folderName || 'Gym Bro'} del tuo Google Drive, visibile solo a chi ha il link.`
              : driveAvailable()
                ? ' Collega Google Drive dal Profilo per avere un link corto al posto di quello lungo.'
                : ''}
          </p>
          <p className="muted small">Chi lo riceve lo apre e tocca "Aggiungi ai miei programmi". Se usa l'app dalla schermata Home, può anche incollare il link in Programmi → Importa.</p>
          {shownUrl && <p className="share-url">{shownUrl}</p>}
        </div>
      </div>
      {info && <InfoSheet k={info} onClose={() => setInfo(null)} />}
    </>
  )
}
