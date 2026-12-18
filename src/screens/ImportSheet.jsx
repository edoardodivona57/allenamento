import { ClipboardPaste, CloudDownload, FileUp, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { decodeProgram, extractCode, toProgram, validate, isStandalone } from '../share.js'
import { parseBackup } from '../store.js'
import { parseDriveLink, fetchDriveFile, driveLinkError, MAX_SHEET_BYTES } from '../driveLink.js'

const MAX_BACKUP_BYTES = 20 * 1024 * 1024
import { InfoBtn, InfoSheet } from './Analysis.jsx'

// Testo di un file → scheda singola, oppure elenco di schede (se è un backup completo)
function readSheetText(textContent) {
  const backup = parseBackup(textContent)
  if (backup) {
    const choices = backup.programs
      .slice(0, 50)
      .map((p) => {
        try {
          return validate(p)
        } catch {
          return null
        }
      })
      .filter(Boolean)
    if (!choices.length) throw new Error('nessuna scheda')
    return { choices }
  }
  return { preview: validate(JSON.parse(textContent)) }
}

// Pannello per importare una scheda: da link, codice incollato o file
export default function ImportSheet({ data, setData, initialCode, onClose, onImported }) {
  const [text, setText] = useState(initialCode ? `#import=${initialCode}` : '')
  const [preview, setPreview] = useState(null)
  const [choices, setChoices] = useState(null) // schede contenute in un backup scaricato da Drive
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [info, setInfo] = useState(null)
  const [copied, setCopied] = useState(false)
  const fileInput = useRef(null)
  const fromFile = useRef(false) // svuoto il campo dopo aver letto un file: l'anteprima del file deve restare
  const fromLink = !!initialCode && !isStandalone() && /iPhone|iPad/.test(navigator.userAgent)

  useEffect(() => {
    let alive = true
    const code = extractCode(text)
    if (!text.trim() && fromFile.current) {
      fromFile.current = false
      return
    }
    setChoices(null)
    if (!text.trim()) {
      setPreview(null)
      setError('')
      return
    }
    const drive = parseDriveLink(text)
    if (drive) {
      setPreview(null)
      setError('')
      setLoading(true)
      fetchDriveFile(drive)
        .then((content) => {
          if (!alive) return
          const r = readSheetText(content)
          if (r.choices?.length === 1) setPreview(r.choices[0])
          else if (r.choices) setChoices(r.choices)
          else setPreview(r.preview)
        })
        .catch((e) => {
          if (!alive) return
          setError(e.code ? driveLinkError(e.code) : 'Il file di Drive non contiene una scheda di Gym Bro.')
        })
        .finally(() => alive && setLoading(false))
      return () => {
        alive = false
      }
    }
    if (!code) {
      setPreview(null)
      setError('Non riconosco questo link o codice.')
      return
    }
    if (code[0] === 'd') setLoading(true)
    decodeProgram(code)
      .finally(() => alive && setLoading(false))
      .then((p) => alive && (setPreview(p), setError('')))
      .catch((e) => alive && (setPreview(null), setError(e.code ? driveLinkError(e.code) : 'Il link sembra incompleto o danneggiato.')))
    return () => {
      alive = false
    }
  }, [text])

  const readFile = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    if (file.size > MAX_BACKUP_BYTES) {
      setError('Il file è troppo grande per essere una scheda o un backup di Gym Bro.')
      return
    }
    const textContent = await file.text()
    // Un backup completo NON sostituisce i dati da qui (si fa da Storico → Ripristina):
    // come per i link di Drive, si sceglie quale programma aggiungere.
    if (!parseBackup(textContent) && file.size > MAX_SHEET_BYTES) {
      setError('Il file è troppo grande per essere una scheda di Gym Bro (massimo 1 MB).')
      return
    }
    try {
      const r = readSheetText(textContent)
      if (text) {
        fromFile.current = true
        setText('')
      }
      setError('')
      if (r.choices?.length > 1) {
        setPreview(null)
        setChoices(r.choices)
      } else setPreview(r.choices ? r.choices[0] : r.preview)
    } catch {
      setError('Il file non contiene una scheda valida.')
    }
  }

  const doImport = () => {
    const program = toProgram(
      preview,
      data.programs.map((p) => p.name),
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
    <>
      <div className="sheet-backdrop" onClick={onClose}>
        <div className="sheet" onClick={(e) => e.stopPropagation()}>
          <div className="grabber" />
          <div className="sheet-head">
            <h2 className="head-with-info">
              Importa scheda <InfoBtn k="coachDrive" onInfo={setInfo} />
            </h2>
            <button className="icon-btn" onClick={onClose} aria-label="Chiudi">
              <X size={20} strokeWidth={2.2} aria-hidden />
            </button>
          </div>

          {fromLink && (
            <div className="card hint-card">
              <strong>Usi l'app dalla schermata Home?</strong>
              <span className="small">
                Safari e l'app sulla Home hanno archivi separati. Per avere la scheda nell'app: copia il link, apri l'app dalla Home, vai in Programmi → Importa
                e incollalo.
              </span>
              <button className="btn small" onClick={copyLink}>
                {copied ? 'Link copiato' : 'Copia link'}
              </button>
            </div>
          )}

          {!initialCode && (
            <>
              <label className="field">
                <span>Incolla il link ricevuto: di Gym Bro o di un file su Google Drive</span>
                <textarea rows={3} value={text} placeholder="https://drive.google.com/file/d/…" onChange={(e) => setText(e.target.value)} />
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

          {loading && (
            <p className="muted small drive-loading">
              <CloudDownload size={16} strokeWidth={2.2} aria-hidden /> Scarico il file da Google Drive…
            </p>
          )}

          {error && <p className="error-text">{error}</p>}

          {choices && !preview && (
            <div className="card import-preview">
              <div className="eyebrow">Il file contiene {choices.length} programmi: scegline uno</div>
              {choices.map((p, i) => (
                <button key={i} className="import-choice" onClick={() => setPreview(p)}>
                  <b>{p.name}</b>
                  <span className="muted small">
                    {p.days.length} giorni
                    {p.meso ? ` · mesociclo di ${p.meso.weeks} settimane` : ''}
                  </span>
                </button>
              ))}
            </div>
          )}

          {preview && (
            <div className="card import-preview">
              <div className="eyebrow">
                Anteprima
                {choices && (
                  <button className="link-btn" onClick={() => setPreview(null)}>
                    Cambia
                  </button>
                )}
              </div>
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
      {info && <InfoSheet k={info} onClose={() => setInfo(null)} />}
    </>
  )
}
