import { tr } from '../i18n.js'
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

  const text = tr('Ti condivido la mia scheda "{0}". Aprila con l\'app Gym Bro:', 'Here\'s my program "{0}". Open it with the Gym Bro app:', [program.name])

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
        else setShort({ state: 'error', error: navigator.onLine === false ? tr('Nessuna connessione: riprova quando sei online.', 'No connection: try again when you\'re online.') : tr('Non sono riuscito a creare il link corto. Riprova.', 'I couldn\'t create the short link. Try again.') })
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
      setStatus(tr('Link copiato', 'Link copied'))
    } catch {
      setStatus(tr('Copia non riuscita: tieni premuto sul link qui sotto per copiarlo.', 'Copy failed: press and hold the link below to copy it.'))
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
              {tr('Condividi scheda', 'Share program')} <InfoBtn k="coachDrive" onInfo={setInfo} />
            </h2>
            <button className="icon-btn" onClick={onClose} aria-label={tr("Chiudi", 'Close')}>
              <X size={20} strokeWidth={2.2} aria-hidden />
            </button>
          </div>
          <div className="card">
            <strong>{program.name}</strong>
            <span className="muted small">
              {program.days.length} {tr('giorni ·', 'days ·')} {exCount} {tr('esercizi', 'exercises')}
            </span>
            <span className="small share-note">
              <Lock size={14} strokeWidth={2.2} aria-hidden /> {tr('Condividi solo la struttura della scheda: giorni, esercizi, serie, reps, recuperi e note. Pesi, storico e profilo restano sul tuo telefono.', 'Share only the structure of the program: days, exercises, sets, reps, rest and notes. Weights, history and profile stay on your phone.')}
            </span>
          </div>
          <button className="btn primary wide" disabled={busy || (!useShort && !longUrl)} onClick={shareLink}>
            <Share size={17} strokeWidth={2.2} aria-hidden /> {busy ? tr('Preparo il link…', 'Preparing the link…') : tr('Condividi link', 'Share link')}
          </button>
          <div className="row">
            <button className="btn grow" disabled={busy || (!useShort && !longUrl)} onClick={copy}>
              {tr('Copia link', 'Copy link')}
            </button>
            <button className="btn grow" onClick={shareFile}>
              {tr('Invia come file', 'Send as file')}
            </button>
          </div>
          {status && <p className="muted small">{status}</p>}
          {short.state === 'auth' && (
            <div className="card hint-card">
              <span className="small">{tr('L\'accesso a Google è scaduto: ricollegati e poi tocca di nuovo "Condividi link".', 'Google access has expired: reconnect, then tap "Share link" again.')}</span>
              <button className="btn small" onClick={() => startAuth({ type: 'sync' })}>
                {tr('Ricollega Google', 'Reconnect Google')}
              </button>
            </div>
          )}
          {short.error && <p className="error-text">{short.error}</p>}
          <p className="muted small share-short-note">
            <Link2 size={14} strokeWidth={2.2} aria-hidden />
            {useShort
              ? tr(' Link corto: la scheda viene salvata nella cartella {0} del tuo Google Drive, visibile solo a chi ha il link.', ' Short link: the program is saved in the {0} folder of your Google Drive, visible only to people with the link.', [ds.folderName || 'Gym Bro'])
              : driveAvailable()
                ? tr(' Collega Google Drive dal Profilo per avere un link corto al posto di quello lungo.', ' Connect Google Drive from Profile to get a short link instead of the long one.')
                : ''}
          </p>
          <p className="muted small">{tr('Chi lo riceve lo apre e tocca "Aggiungi ai miei programmi". Se usa l\'app dalla schermata Home, può anche incollare il link in Programmi → Importa.', 'The recipient opens it and taps "Add to my programs". If they use the app from the Home Screen, they can also paste the link in Programs → Import.')}</p>
          {shownUrl && <p className="share-url">{shownUrl}</p>}
        </div>
      </div>
      {info && <InfoSheet k={info} onClose={() => setInfo(null)} />}
    </>
  )
}
