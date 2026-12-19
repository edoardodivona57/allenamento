import { exName } from '../exercises.js'
import { tr } from '../i18n.js'
import { ClipboardPaste, CloudDownload, FileUp, Lock, ShieldCheck, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { decodeProgram, extractCode, toProgram, validate, isStandalone } from '../share.js'
import { parseBackup } from '../store.js'
import { parseDriveLink, fetchDriveFile, driveLinkError, MAX_SHEET_BYTES } from '../driveLink.js'
import { driveAvailable, tokenValid, startAuth, fetchApprovedFile } from '../drive.js'
import { approveFile } from '../picker.js'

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
    if (!choices.length) throw new Error(tr('nessuna scheda', 'no program'))
    return { choices }
  }
  return { preview: validate(JSON.parse(textContent)) }
}

// Pannello per importare una scheda: da link, codice incollato o file
export default function ImportSheet({ data, setData, initialCode, afterAuth, onClose, onImported }) {
  const [text, setText] = useState(initialCode ? `#import=${initialCode}` : '')
  const [preview, setPreview] = useState(null)
  const [choices, setChoices] = useState(null) // schede contenute in un backup scaricato da Drive
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [info, setInfo] = useState(null)
  const [copied, setCopied] = useState(false)
  // Scheda privata: { id, step: 'login' | 'approve' | 'working', owner }
  const [priv, setPriv] = useState(null)
  const autoPick = useRef(!!afterAuth)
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
    setPriv(null)
    setFrom('')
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
          // file non pubblico: forse è condiviso solo con questo account (scheda privata), provo con l'accesso Google
          if (e.code === 'private' && drive.id && driveAvailable()) return openPrivate(drive.id)
          setError(e.code ? driveLinkError(e.code) : tr('Il file di Drive non contiene una scheda di Gym Bro.', 'The Drive file doesn\'t contain a Gym Bro program.'))
        })
        .finally(() => alive && setLoading(false))
      return () => {
        alive = false
      }
    }
    if (!code) {
      setPreview(null)
      setError(tr('Non riconosco questo link o codice.', 'I don\'t recognise this link or code.'))
      return
    }
    if (code[0] === 'p') {
      setPreview(null)
      setError('')
      openPrivate(code.slice(1))
      return
    }
    if (code[0] === 'd') setLoading(true)
    decodeProgram(code)
      .finally(() => alive && setLoading(false))
      .then((p) => alive && (setPreview(p), setError('')))
      .catch((e) => {
        if (!alive) return
        setPreview(null)
        // link corto di un file non pubblico: forse è condiviso solo con questo account, provo la via privata
        if (e.code === 'private' && code[0] === 'd' && driveAvailable()) return openPrivate(code.slice(1))
        setError(e.code ? driveLinkError(e.code) : tr('Il link sembra incompleto o danneggiato.', 'The link looks incomplete or damaged.'))
      })
    return () => {
      alive = false
    }
  }, [text])

  // Scheda privata: la leggo con l'accesso Google dell'atleta; se non l'ha ancora approvata apro la finestra di Google
  const showSheet = (content, owner) => {
    const r = readSheetText(content)
    setPriv(null)
    setFrom(owner)
    if (r.choices?.length === 1) setPreview(r.choices[0])
    else if (r.choices) setChoices(r.choices)
    else setPreview(r.preview)
  }
  const privError = (e, id) => {
    if (e.code === 401) return setPriv({ id, step: 'login' })
    setPriv({ id, step: 'approve' })
    setError(
      e.code === 'format' || e.code === 'tooBig' || e.code === 'network'
        ? driveLinkError(e.code)
        : e instanceof SyntaxError || e.message === tr('nessuna scheda', 'no program')
          ? tr('Il file di Drive non contiene una scheda di Gym Bro.', 'The Drive file doesn\'t contain a Gym Bro program.')
          : e.code === 'picker'
            ? tr('Non riesco ad aprire la finestra di Google. Riprova tra poco.', 'I can\'t open the Google window. Try again shortly.')
            : tr('Non riesco ad aprire la scheda. Controlla di aver scelto l\'account Google a cui l\'ha mandata il tuo allenatore.', 'I can\'t open the program. Check you chose the Google account your coach sent it to.'),
    )
  }
  async function openPrivate(id) {
    if (!driveAvailable()) return setError(driveLinkError('unavailable'))
    if (!tokenValid()) return setPriv({ id, step: 'login' })
    setPriv({ id, step: 'working' })
    try {
      const { text: content, owner } = await fetchApprovedFile(id, MAX_SHEET_BYTES)
      showSheet(content, owner)
    } catch (e) {
      if (e.code !== 403 && e.code !== 404) return privError(e, id)
      setPriv({ id, step: 'approve' })
      if (autoPick.current) {
        autoPick.current = false
        approve(id)
      }
    }
  }
  async function approve(id) {
    setError('')
    setPriv({ id, step: 'working' })
    try {
      const picked = await approveFile(id)
      if (!picked) return setPriv({ id, step: 'approve' })
      const { text: content, owner } = await fetchApprovedFile(picked, MAX_SHEET_BYTES)
      showSheet(content, owner)
    } catch (e) {
      privError(e, id)
    }
  }
  const login = () => startAuth({ type: 'approve', code: 'p' + priv.id })
  const [from, setFrom] = useState('')

  const readFile = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    if (file.size > MAX_BACKUP_BYTES) {
      setError(tr('Il file è troppo grande per essere una scheda o un backup di Gym Bro.', 'The file is too large to be a Gym Bro program or backup.'))
      return
    }
    const textContent = await file.text()
    // Un backup completo NON sostituisce i dati da qui (si fa da Storico → Ripristina):
    // come per i link di Drive, si sceglie quale programma aggiungere.
    if (!parseBackup(textContent) && file.size > MAX_SHEET_BYTES) {
      setError(tr('Il file è troppo grande per essere una scheda di Gym Bro (massimo 1 MB).', 'The file is too large to be a Gym Bro program (max 1 MB).'))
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
      setError(tr('Il file non contiene una scheda valida.', 'The file doesn\'t contain a valid program.'))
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
              {tr('Importa scheda', 'Import program')} <InfoBtn k="coachDrive" onInfo={setInfo} />
            </h2>
            <button className="icon-btn" onClick={onClose} aria-label={tr("Chiudi", 'Close')}>
              <X size={20} strokeWidth={2.2} aria-hidden />
            </button>
          </div>

          {fromLink && (
            <div className="card hint-card">
              <strong>{tr('Usi l\'app dalla schermata Home?', 'Using the app from the Home Screen?')}</strong>
              <span className="small">
                {tr('Safari e l\'app sulla Home hanno archivi separati. Per avere la scheda nell\'app: copia il link, apri l\'app dalla Home, vai in Programmi → Importa e incollalo.', 'Safari and the Home Screen app have separate storage. To get the program in the app: copy the link, open the app from the Home Screen, go to Programs → Import and paste it.')}
              </span>
              <button className="btn small" onClick={copyLink}>
                {copied ? tr('Link copiato', 'Link copied') : tr('Copia link', 'Copy link')}
              </button>
            </div>
          )}

          {!initialCode && (
            <>
              <label className="field">
                <span>{tr('Incolla il link ricevuto: di Gym Bro o di un file su Google Drive', 'Paste the link you received: from Gym Bro or a Google Drive file')}</span>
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
                    <ClipboardPaste size={16} strokeWidth={2.2} aria-hidden /> {tr('Incolla', 'Paste')}
                  </button>
                )}
                <button className="btn small" onClick={() => fileInput.current.click()}>
                  <FileUp size={16} strokeWidth={2.2} aria-hidden /> {tr('Da file', 'From file')}
                </button>
                <input ref={fileInput} type="file" hidden onChange={readFile} />
              </div>
            </>
          )}

          {loading && (
            <p className="muted small drive-loading">
              <CloudDownload size={16} strokeWidth={2.2} aria-hidden /> {tr('Scarico il file da Google Drive…', 'Downloading the file from Google Drive…')}
            </p>
          )}

          {priv && (
            <div className="card hint-card">
              <strong>
                <Lock size={16} strokeWidth={2.4} aria-hidden /> {tr('Scheda privata', 'Private program')}
              </strong>
              <span className="small">
                {priv.step === 'login'
                  ? tr('Questa scheda è condivisa solo con un account Google. Accedi con l\'account a cui l\'ha mandata il tuo allenatore e approvala: serve una volta sola.', 'This program is shared with one Google account only. Sign in with the account your coach sent it to and approve it: you only need to do this once.')
                  : tr('Tocca "Approva" e scegli la scheda nella finestra di Google: Gym Bro potrà leggere solo quel file.', 'Tap "Approve" and pick the program in the Google window: Gym Bro will only be able to read that file.')}
              </span>
              <button className="btn primary" disabled={priv.step === 'working'} onClick={() => (priv.step === 'login' ? login() : approve(priv.id))}>
                <ShieldCheck size={16} strokeWidth={2.2} aria-hidden />{' '}
                {priv.step === 'working' ? tr('Apro la scheda…', 'Opening the program…') : priv.step === 'login' ? tr('Accedi con Google e approva', 'Sign in with Google and approve') : tr('Approva la scheda', 'Approve the program')}
              </button>
              {priv.step !== 'login' && (
                <button className="link-btn small" onClick={() => startAuth({ type: 'approve', code: 'p' + priv.id })}>
                  {tr('Usa un altro account Google', 'Use another Google account')}
                </button>
              )}
            </div>
          )}

          {error && <p className="error-text">{error}</p>}

          {choices && !preview && (
            <div className="card import-preview">
              <div className="eyebrow">{tr('Il file contiene', 'The file contains')} {choices.length} {tr('programmi: scegline uno', 'programs: choose one')}</div>
              {choices.map((p, i) => (
                <button key={i} className="import-choice" onClick={() => setPreview(p)}>
                  <b>{p.name}</b>
                  <span className="muted small">
                    {p.days.length} {tr('giorni', 'days')}
                    {p.meso ? tr(' · mesociclo di {0} settimane', ' · {0}-week mesocycle', [p.meso.weeks]) : ''}
                  </span>
                </button>
              ))}
            </div>
          )}

          {preview && (
            <div className="card import-preview">
              <div className="eyebrow">
                {tr('Anteprima', 'Preview')}
                {from ? ` · ${tr('da', 'from')} ${from}` : ''}
                {choices && (
                  <button className="link-btn" onClick={() => setPreview(null)}>
                    {tr('Cambia', 'Change')}
                  </button>
                )}
              </div>
              <strong className="import-name">{preview.name}</strong>
              <span className="muted small">
                {preview.days.length} {tr('giorni ·', 'days ·')} {exCount} {tr('esercizi', 'exercises')}
                {preview.meso ? tr(' · mesociclo di {0} settimane', ' · {0}-week mesocycle', [preview.meso.weeks]) : ''}
              </span>
              {preview.days.map((d, i) => (
                <div key={i} className="import-day">
                  <b>{d.name}</b>
                  <span className="muted small">{(d.exercises || []).map((e) => `${exName(e.name)} ${e.sets}×${e.reps}`).join(' · ')}</span>
                </div>
              ))}
            </div>
          )}

          <div className="sheet-actions">
            <button className="btn primary" disabled={!preview} onClick={doImport}>
              {tr('Aggiungi ai miei programmi', 'Add to my programs')}
            </button>
          </div>
          <span className="muted small">
            {priv
              ? tr('Gym Bro vede solo i file che approvi tu, non il resto del tuo Drive.', 'Gym Bro only sees the files you approve, not the rest of your Drive.')
              : tr('La scheda viene aggiunta accanto alle tue: nessun dato esistente viene modificato.', 'The program is added next to yours: no existing data is changed.')}
          </span>
        </div>
      </div>
      {info && <InfoSheet k={info} onClose={() => setInfo(null)} />}
    </>
  )
}
