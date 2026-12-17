import { useRef } from 'react'
import { EXERCISE_FEEDBACK, findFeedback, formatDate, formatDuration } from '../store.js'

export default function History({ data, setData, go }) {
  const fileInput = useRef(null)

  const exportData = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `allenamento-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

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

      {data.history.length === 0 && <p className="muted">Nessun allenamento salvato. Finisci il primo e lo trovi qui.</p>}

      <div className="list">
        {data.history.map((w) => {
          const sets = w.exercises.reduce((n, e) => n + e.setsLog.filter((s) => s.done).length, 0)
          const icons = w.exercises
            .map((e) => findFeedback(EXERCISE_FEEDBACK, e.exerciseFeedback)?.icon)
            .filter(Boolean)
            .join(' ')
          return (
            <button key={w.id} className="card history-card" onClick={() => go('workout', { workoutId: w.id })}>
              <div className="eyebrow">{formatDate(w.startedAt)}</div>
              <strong>
                {w.dayName} <span className="muted">· {w.programName}</span>
              </strong>
              <div className="muted small">
                {sets} serie · {formatDuration(w.startedAt, w.finishedAt)} {icons && `· ${icons}`}
              </div>
            </button>
          )
        })}
      </div>

      <section className="backup">
        <h2 className="section-title">Backup dati</h2>
        <p className="muted small">
          I dati sono salvati solo su questo dispositivo. Esporta un backup ogni tanto, o per spostarli su un altro telefono.
        </p>
        <div className="row">
          <button className="btn" onClick={exportData}>
            ⬇ Esporta
          </button>
          <button className="btn" onClick={() => fileInput.current.click()}>
            ⬆ Importa
          </button>
          <input ref={fileInput} type="file" accept="application/json" hidden onChange={importData} />
        </div>
      </section>
    </>
  )
}
