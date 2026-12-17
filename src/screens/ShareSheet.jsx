import { Lock, Share } from 'lucide-react'
import { useEffect, useState } from 'react'
import { encodeProgram, shareUrl, programFile } from '../share.js'

export default function ShareSheet({ program, onClose }) {
  const [url, setUrl] = useState('')
  const [status, setStatus] = useState('')

  useEffect(() => {
    encodeProgram(program).then((code) => setUrl(shareUrl(code)))
  }, [program])

  const text = `Ti condivido la mia scheda "${program.name}". Aprila con l'app Allenamento:`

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
            <Lock size={14} strokeWidth={2.2} aria-hidden /> Condividi solo la struttura della scheda: giorni, esercizi, serie, reps, recuperi e note. Pesi, storico e
            profilo restano sul tuo telefono.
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
        {status && <p className="muted small">{status}</p>}
        <p className="muted small">
          Chi lo riceve lo apre e tocca "Aggiungi ai miei programmi". Se usa l'app dalla schermata Home, può anche incollare
          il link in Programmi → Importa.
        </p>
        {url && <p className="share-url">{url}</p>}
      </div>
    </div>
  )
}
