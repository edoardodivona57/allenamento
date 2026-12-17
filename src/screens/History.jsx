import { useEffect, useRef, useState } from 'react'
import { listSnapshots } from '../autoBackup.js'
import { FbIcon } from '../icons.jsx'
import { Download, Upload, ShieldCheck, ChartLine, History as HistoryIc } from 'lucide-react'
import { EXERCISE_FEEDBACK, findFeedback, formatDate, formatDuration, exportBackup, autoBackupOn, daysSince, parseBackup, confirmRestore } from '../store.js'
import { BackupReminder } from '../components.jsx'
import DriveCard from './DriveCard.jsx'
import { useDrive } from '../drive.js'

export default function History({ data, setData, go }) {
  const fileInput = useRef(null)

  const exportData = () => exportBackup(data, setData)
  const autoOn = autoBackupOn(data)
  const onDrive = !!useDrive().folderId

  // Copie automatiche interne (aggiornate a ogni modifica)
  const [snaps, setSnaps] = useState([])
  const [showSnaps, setShowSnaps] = useState(false)
  const [showWhere, setShowWhere] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => listSnapshots().then(setSnaps), 2600)
    return () => clearTimeout(t)
  }, [data])
  const restoreSnap = (snap) => {
    const backup = parseBackup(JSON.stringify(snap.data))
    if (!backup || !confirmRestore(backup)) return
    setData(backup)
    alert('Copia ripristinata.')
  }
  const snapLabel = (iso) =>
    new Date(iso).toLocaleString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

  const importData = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    const backup = parseBackup(await file.text())
    if (!backup) {
      alert('Questo file non è un backup di Gym Bro. Scegli il file .json creato con "Esporta".')
      return
    }
    if (!confirmRestore(backup)) return
    setData(backup)
    alert('Backup ripristinato.')
  }


  return (
    <>
      <header className="page-header">
        <h1>Storico</h1>
      </header>

      <BackupReminder data={data} setData={setData} />

      {data.history.length === 0 && (
        <div className="empty-state">
          <span className="empty-ic"><ChartLine size={26} strokeWidth={1.8} aria-hidden /></span>
          <strong>Nessuna sessione registrata</strong>
          <p className="muted small">Le sessioni completate compariranno qui, con serie, durata e valutazioni.</p>
        </div>
      )}

      <div className="list">
        {data.history.map((w) => {
          const sets = w.exercises.reduce((n, e) => n + e.setsLog.filter((s) => s.done).length, 0)
          const icons = w.exercises.map((e) => findFeedback(EXERCISE_FEEDBACK, e.exerciseFeedback)?.id).filter(Boolean)
          return (
            <button key={w.id} className="card history-card" onClick={() => go('workout', { workoutId: w.id })}>
              <div className="eyebrow">{formatDate(w.startedAt)}</div>
              <strong>
                {w.dayName} <span className="muted">· {w.programName}</span>
              </strong>
              <div className="muted small">
                {sets} serie · {formatDuration(w.startedAt, w.finishedAt)} {icons.length > 0 && (
                  <span className="inline-fb">
                    ·{' '}
                    {icons.map((id, i) => (
                      <FbIcon key={i} id={id} size={13} />
                    ))}
                  </span>
                )}
              </div>
            </button>
          )
        })}
      </div>

      <section className="backup">
        <span className="eyebrow">Dati e backup</span>
        <div className="backup-card">
          <div className="backup-head">
            <span className="backup-ic"><ShieldCheck size={20} strokeWidth={2} aria-hidden /></span>
            <div>
              <strong>Archivio locale</strong>
              <p className="muted small">
                {data.settings?.lastBackupAt
                  ? `Ultimo backup ${daysSince(data.settings.lastBackupAt) === 0 ? 'oggi' : `${daysSince(data.settings.lastBackupAt)} giorni fa`}`
                  : 'Nessun backup eseguito'}
                {' · '}{onDrive ? 'copia anche su Google Drive' : 'dati salvati solo su questo dispositivo'}
              </p>
            </div>
          </div>
          <div className="backup-actions">
            <button className="btn small" onClick={exportData}>
              <Download size={16} strokeWidth={2.2} aria-hidden /> Esporta
            </button>
            <button className="btn small" onClick={() => fileInput.current.click()}>
              <Upload size={16} strokeWidth={2.2} aria-hidden /> Ripristina
            </button>
          </div>
          <input ref={fileInput} type="file" hidden onChange={importData} />
          {data.settings?.lastBackupAt && (
            <p className="muted small backup-note">Ultimo file esportato: {snapLabel(data.settings.lastBackupAt)}</p>
          )}
          <button className="link-btn backup-where" onClick={() => setShowWhere((v) => !v)}>
            {showWhere ? 'Nascondi' : 'Dove viene salvato il file?'}
          </button>
          {showWhere && (
            <div className="backup-steps">
              <p className="small">
                Su iPhone un'app web non può scegliere da sola la cartella: la scegli tu la prima volta, poi usa sempre la stessa.
                Consiglio questa: <b>File › Sul mio iPhone › Gym Bro</b>.
              </p>
              <strong className="small">Salvare il backup</strong>
              <ol className="small">
                <li>Tocca <b>Esporta</b>, poi <b>Salva su File</b>.</li>
                <li>Scegli <b>Sul mio iPhone</b>. La prima volta crea la cartella <b>Gym Bro</b> (icona cartella con il +).</li>
                <li>Apri la cartella Gym Bro e tocca <b>Salva</b>. Se chiede, scegli <b>Sostituisci</b>: tieni sempre solo l'ultimo backup.</li>
              </ol>
              <strong className="small">Ripristinare</strong>
              <ol className="small">
                <li>Tocca <b>Ripristina</b>, poi <b>Sfoglia</b>.</li>
                <li>Apri <b>Sul mio iPhone › Gym Bro</b> e tocca <b>gym-bro-backup.json</b>.</li>
                <li>Conferma: i dati di questo telefono vengono sostituiti con quelli del file.</li>
              </ol>
              <p className="muted small">
                Se il file finisce altrove, cercalo nell'app File con la ricerca: "gym-bro-backup". Con Safari i download vanno di solito in
                File › Download.
              </p>
            </div>
          )}
        </div>
        <DriveCard data={data} setData={setData} />
        <div className="backup-card">
          <div className="backup-head">
            <span className="backup-ic"><HistoryIc size={20} strokeWidth={2} aria-hidden /></span>
            <div>
              <strong>Copia automatica</strong>
              <p className="muted small">
                {!autoOn
                  ? 'Disattivata · ti chiederò di scaricare un backup dopo ogni modifica'
                  : `${snaps.length ? `Aggiornata ${snapLabel(snaps[0].savedAt)}` : 'Si crea alla prossima modifica'} · a ogni modifica, sul telefono. Non sostituisce il file se cancelli l'app.`}
              </p>
            </div>
            <button
              className={`switch ${autoOn ? 'on' : ''}`}
              onClick={() => setData((d) => ({ ...d, settings: { ...(d.settings || {}), autoBackup: !autoBackupOn(d) } }))}
              role="switch"
              aria-checked={autoOn}
              aria-label="Backup automatico"
            >
              <span />
            </button>
          </div>
          {snaps.length > 0 && (
            <button className="btn small" onClick={() => setShowSnaps((v) => !v)}>
              {showSnaps ? 'Nascondi copie' : `Vedi copie (${snaps.length})`}
            </button>
          )}
          {showSnaps && (
            <div className="snap-list">
              {snaps.map((s, i) => (
                <div key={s.key} className="snap-row">
                  <div>
                    <strong className="small">{i === 0 && s.key === 'latest' ? 'Ultima' : 'Giornaliera'}</strong>
                    <div className="muted small">
                      {snapLabel(s.savedAt)} · {(s.data.programs || []).length} programmi · {(s.data.history || []).length} allenamenti
                    </div>
                  </div>
                  <button className="btn small ghost" onClick={() => restoreSnap(s)}>Ripristina</button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  )
}
