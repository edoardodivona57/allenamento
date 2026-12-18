import { tr, locale } from '../i18n.js'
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
    alert(tr('Copia ripristinata.', 'Copy restored.'))
  }
  const snapLabel = (iso) =>
    new Date(iso).toLocaleString(locale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

  const importData = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    const backup = parseBackup(await file.text())
    if (!backup) {
      alert(tr('Questo file non è un backup di Gym Bro. Scegli il file .json creato con "Esporta".', 'This file is not a Gym Bro backup. Choose the .json file created with "Export".'))
      return
    }
    if (!confirmRestore(backup)) return
    setData(backup)
    alert(tr('Backup ripristinato.', 'Backup restored.'))
  }


  return (
    <>
      <header className="page-header">
        <h1>{tr('Storico', 'History')}</h1>
      </header>

      <BackupReminder data={data} setData={setData} />

      {data.history.length === 0 && (
        <div className="empty-state">
          <span className="empty-ic"><ChartLine size={26} strokeWidth={1.8} aria-hidden /></span>
          <strong>{tr('Nessuna sessione registrata', 'No sessions recorded')}</strong>
          <p className="muted small">{tr('Le sessioni completate compariranno qui, con serie, durata e valutazioni.', 'Completed sessions will appear here, with sets, duration and ratings.')}</p>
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
                {sets} {tr('serie ·', 'sets ·')} {formatDuration(w.startedAt, w.finishedAt)} {icons.length > 0 && (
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
        <span className="eyebrow">{tr('Dati e backup', 'Data and backup')}</span>
        <div className="backup-card">
          <div className="backup-head">
            <span className="backup-ic"><ShieldCheck size={20} strokeWidth={2} aria-hidden /></span>
            <div>
              <strong>{tr('Archivio locale', 'Local storage')}</strong>
              <p className="muted small">
                {data.settings?.lastBackupAt
                  ? daysSince(data.settings.lastBackupAt) === 0 ? tr('Ultimo backup oggi', 'Last backup today') : tr('Ultimo backup {0} giorni fa', 'Last backup {0} days ago', [daysSince(data.settings.lastBackupAt)])
                  : tr('Nessun backup eseguito', 'No backup yet')}
                {' · '}{onDrive ? tr('copia anche su Google Drive', 'also copied to Google Drive') : tr('dati salvati solo su questo dispositivo', 'data saved only on this device')}
              </p>
            </div>
          </div>
          <div className="backup-actions">
            <button className="btn small" onClick={exportData}>
              <Download size={16} strokeWidth={2.2} aria-hidden /> {tr('Esporta', 'Export')}
            </button>
            <button className="btn small" onClick={() => fileInput.current.click()}>
              <Upload size={16} strokeWidth={2.2} aria-hidden /> {tr('Ripristina', 'Restore')}
            </button>
          </div>
          <input ref={fileInput} type="file" hidden onChange={importData} />
          {data.settings?.lastBackupAt && (
            <p className="muted small backup-note">{tr('Ultimo file esportato:', 'Last exported file:')} {snapLabel(data.settings.lastBackupAt)}</p>
          )}
          <button className="link-btn backup-where" onClick={() => setShowWhere((v) => !v)}>
            {showWhere ? tr('Nascondi', 'Hide') : tr('Dove viene salvato il file?', 'Where is the file saved?')}
          </button>
          {showWhere && (
            <div className="backup-steps">
              <p className="small">
                {tr('Su iPhone un\'app web non può scegliere da sola la cartella: la scegli tu la prima volta, poi usa sempre la stessa. Consiglio questa:', 'On iPhone a web app can\'t choose the folder by itself: you pick it the first time, then always use the same one. I recommend this one:')} <b>{tr('File › Sul mio iPhone › Gym Bro', 'Files › On My iPhone › Gym Bro')}</b>.
              </p>
              <strong className="small">{tr('Salvare il backup', 'Saving the backup')}</strong>
              <ol className="small">
                <li>{tr('Tocca', 'Tap')} <b>{tr('Esporta', 'Export')}</b>{tr(', poi', ', then')} <b>{tr('Salva su File', 'Save to Files')}</b>.</li>
                <li>{tr('Scegli', 'Choose')} <b>{tr('Sul mio iPhone', 'On My iPhone')}</b>{tr('. La prima volta crea la cartella', '. The first time, create the folder')} <b>{tr('Gym Bro', 'Gym Bro')}</b> {tr('(icona cartella con il +).', '(folder icon with the +).')}</li>
                <li>{tr('Apri la cartella Gym Bro e tocca', 'Open the Gym Bro folder and tap')} <b>{tr('Salva', 'Save')}</b>{tr('. Se chiede, scegli', '. If asked, choose')} <b>{tr('Sostituisci', 'Replace')}</b>{tr(': tieni sempre solo l\'ultimo backup.', ': always keep only the latest backup.')}</li>
              </ol>
              <strong className="small">{tr('Ripristinare', 'Restoring')}</strong>
              <ol className="small">
                <li>{tr('Tocca', 'Tap')} <b>{tr('Ripristina', 'Restore')}</b>{tr(', poi', ', then')} <b>{tr('Sfoglia', 'Browse')}</b>.</li>
                <li>{tr('Apri', 'Open')} <b>{tr('Sul mio iPhone › Gym Bro', 'On My iPhone › Gym Bro')}</b> {tr('e tocca', 'and tap')} <b>gym-bro-backup.json</b>.</li>
                <li>{tr('Conferma: i dati di questo telefono vengono sostituiti con quelli del file.', 'Confirm: the data on this phone is replaced with the data in the file.')}</li>
              </ol>
              <p className="muted small">
                {tr('Se il file finisce altrove, cercalo nell\'app File con la ricerca: "gym-bro-backup". Con Safari i download vanno di solito in File › Download.', 'If the file ends up elsewhere, search for it in the Files app: "gym-bro-backup". With Safari, downloads usually go to Files › Downloads.')}
              </p>
            </div>
          )}
        </div>
        <DriveCard data={data} setData={setData} />
        <div className="backup-card">
          <div className="backup-head">
            <span className="backup-ic"><HistoryIc size={20} strokeWidth={2} aria-hidden /></span>
            <div>
              <strong>{tr('Copia automatica', 'Automatic copy')}</strong>
              <p className="muted small">
                {!autoOn
                  ? tr('Disattivata · ti chiederò di scaricare un backup dopo ogni modifica', 'Off · I\'ll ask you to download a backup after every change')
                  : (snaps.length ? tr('Aggiornata {0}', 'Updated {0}', [snapLabel(snaps[0].savedAt)]) : tr('Si crea alla prossima modifica', 'Created on the next change')) + tr(" · a ogni modifica, sul telefono. Non sostituisce il file se cancelli l'app.", " · on every change, on the phone. It doesn't replace the file if you delete the app.")}
              </p>
            </div>
            <button
              className={`switch ${autoOn ? 'on' : ''}`}
              onClick={() => setData((d) => ({ ...d, settings: { ...(d.settings || {}), autoBackup: !autoBackupOn(d) } }))}
              role="switch"
              aria-checked={autoOn}
              aria-label={tr("Backup automatico", 'Automatic backup')}
            >
              <span />
            </button>
          </div>
          {snaps.length > 0 && (
            <button className="btn small" onClick={() => setShowSnaps((v) => !v)}>
              {showSnaps ? tr('Nascondi copie', 'Hide copies') : tr('Vedi copie ({0})', 'See copies ({0})', [snaps.length])}
            </button>
          )}
          {showSnaps && (
            <div className="snap-list">
              {snaps.map((s, i) => (
                <div key={s.key} className="snap-row">
                  <div>
                    <strong className="small">{i === 0 && s.key === 'latest' ? tr('Ultima', 'Latest') : tr('Giornaliera', 'Daily')}</strong>
                    <div className="muted small">
                      {snapLabel(s.savedAt)} · {(s.data.programs || []).length} {tr('programmi ·', 'programs ·')} {(s.data.history || []).length} {tr('allenamenti', 'workouts')}
                    </div>
                  </div>
                  <button className="btn small ghost" onClick={() => restoreSnap(s)}>{tr('Ripristina', 'Restore')}</button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  )
}
