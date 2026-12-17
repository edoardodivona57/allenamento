import { ClipboardPaste, FileUp, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { decodeProgram, extractCode, toProgram, validate, isStandalone } from '../share.js'
import { parseBackup, confirmRestore } from '../store.js'

// Pannello per importare una scheda: da link, codice incollato o file
export default function ImportSheet({ data, setData, initialCode, onClose, onImported }) {
  const [text, setText] = useState(initialCode ? `#import=${initialCode}` : '')
  const [preview, setPreview] = useState(null)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const fileInput = useRef(null)
  const fromLink = !!initialCode && !isStandalone() && /iPhone|iPad/.test(navigator.userAgent)

  useEffect(() => {
    let alive = true
    const code = extractCode(text)
    if (!text.trim()) {
      setPreview(null)
      setError('')
      return
    }
    if (!code) {
      setPreview(null)
      setError('Non riconosco questo link o codice.')
      return
    }
    decodeProgram(code)
      .then((p) => alive && (setPreview(p), setError('')))
      .catch(() => alive && (setPreview(null), setError('Il link sembra incompleto o danneggiato.')))
    return () => {
      alive = false
    }
  }, [text])

  const readFile = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    const textContent = await file.text()
    // Se è un backup completo, lo ripristina tutto insieme
    const backup = parseBackup(textContent)
    if (backup) {
      if (!confirmRestore(backup)) return
      setData(backup)
      onClose()
      alert('Backup ripristinato.')
      return
    }
    try {
      setPreview(validate(JSON.parse(textContent)))
      setError('')
      setText('')
    } catch {
      setError('Il file non contiene una scheda valida.')
    }
  }

  const doImport = () => {
    const program = toProgram(
      preview,
      data.programs.map((p) => p.name)
    )
    setData((d) => ({ ...d, programs: [...d.programs, program] }))
    onImported(program)
  }

  const copyLink = async () => {
    await navigator.clipboard?.writeText(window.location.href)
    setCopied(true)
  }

  const exCount = preview ? preview.days.reduce((n, d) => n + (d.exercises?.length || 0), 0) : 0

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        <div className="sheet-head">
          <h2>Importa scheda</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Chiudi">
            <X size={20} strokeWidth={2.2} aria-hidden />
          </button>
        </div>

        {fromLink && (
          <div className="card hint-card">
            <strong>Usi l'app dalla schermata Home?</strong>
            <span className="small">
              Safari e l'app sulla Home hanno archivi separati. Per avere la scheda nell'app: copia il link, apri l'app
              dalla Home, vai in Programmi → Importa e incollalo.
            </span>
            <button className="btn small" onClick={copyLink}>
              {copied ? 'Link copiato' : 'Copia link'}
            </button>
          </div>
        )}

        {!initialCode && (
          <>
            <label className="field">
              <span>Incolla il link o il codice ricevuto</span>
              <textarea rows={3} value={text} placeholder="https://…#import=…" onChange={(e) => setText(e.target.value)} />
            </label>
            <div className="row">
              {navigator.clipboard?.readText && (
                <button
                  className="btn small"
                  onClick={async () => {
                    try {
                      setText(await navigator.clipboard.readText())
                    } catch {
                      /* permesso negato */
                    }
                  }}
                >
                  <ClipboardPaste size={16} strokeWidth={2.2} aria-hidden /> Incolla
                </button>
              )}
              <button className="btn small" onClick={() => fileInput.current.click()}>
                <FileUp size={16} strokeWidth={2.2} aria-hidden /> Da file
              </button>
              <input ref={fileInput} type="file" hidden onChange={readFile} />
            </div>
          </>
        )}

        {error && <p className="error-text">{error}</p>}

        {preview && (
          <div className="card import-preview">
            <div className="eyebrow">Anteprima</div>
            <strong className="import-name">{preview.name}</strong>
            <span className="muted small">
              {preview.days.length} giorni · {exCount} esercizi
              {preview.meso ? ` · mesociclo di ${preview.meso.weeks} settimane` : ''}
            </span>
            {preview.days.map((d, i) => (
              <div key={i} className="import-day">
                <b>{d.name}</b>
                <span className="muted small">{(d.exercises || []).map((e) => `${e.name} ${e.sets}×${e.reps}`).join(' · ')}</span>
              </div>
            ))}
          </div>
        )}

        <div className="sheet-actions">
          <button className="btn primary" disabled={!preview} onClick={doImport}>
            Aggiungi ai miei programmi
          </button>
        </div>
        <span className="muted small">La scheda viene aggiunta accanto alle tue: nessun dato esistente viene modificato.</span>
      </div>
    </div>
  )
}
