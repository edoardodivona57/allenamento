import { useRef } from 'react'
import { FbIcon } from '../icons.jsx'
import { Download, Upload, ShieldCheck, ChartLine } from 'lucide-react'
import { EXERCISE_FEEDBACK, findFeedback, formatDate, formatDuration, exportBackup, daysSince } from '../store.js'
import { BackupReminder } from '../components.jsx'

export default function History({ data, setData, go }) {
  const fileInput = useRef(null)

  const exportData = () => exportBackup(data, setData)

  const importData = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      const parsed = JSON.parse(await file.text())
      if (!Array.isArray(parsed.programs) || !Array.isArray(parsed.history)) throw new Error()
      if (!confirm('Sostituire tutti i dati attuali con quelli del backup?')) return
      setData({
        programs: parsed.programs,
        history: parsed.history,
        active: parsed.active ?? null,
        profile: parsed.profile ?? {},
        measurements: parsed.measurements ?? [],
        settings: parsed.settings ?? {},
      })
    } catch {
      alert('File di backup non valido.')
    }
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
                {' · '}dati salvati solo su questo dispositivo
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
          <input ref={fileInput} type="file" accept="application/json" hidden onChange={importData} />
        </div>
      </section>
    </>
  )
}
