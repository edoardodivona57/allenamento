import { SubHeader } from '../components.jsx'
import { FbIcon } from '../icons.jsx'
import { supersetInfo, doneDrops } from '../techniques.js'
import { WEIGHT_FEEDBACK, EXERCISE_FEEDBACK, findFeedback, formatDate, formatDuration } from '../store.js'

export default function WorkoutDetail({ data, setData, go, workoutId }) {
  const w = data.history.find((h) => h.id === workoutId)
  if (!w) {
    return (
      <div className="empty">
        <p>Allenamento non trovato.</p>
        <button className="btn" onClick={() => go('history')}>
          Torna allo storico
        </button>
      </div>
    )
  }

  const remove = () => {
    if (!confirm('Eliminare questo allenamento dallo storico?')) return
    setData((d) => ({ ...d, history: d.history.filter((h) => h.id !== workoutId) }))
    go('history')
  }

  return (
    <>
      <SubHeader title="Allenamento" onBack={() => go('history')} />
      <div className="eyebrow">{formatDate(w.startedAt)}</div>
      <h1>{w.dayName}</h1>
      <p className="muted">
        {w.programName} · {formatDuration(w.startedAt, w.finishedAt)}
      </p>
      {w.autoClosed && <p className="muted small">Chiuso automaticamente dopo 10 minuti di inattività: la fine è l'ultima attività registrata.</p>}

      <div className="list">
        {w.exercises.map((e, i) => {
          const ss = supersetInfo(w.exercises)[i]
          const wf = findFeedback(WEIGHT_FEEDBACK, e.weightFeedback)
          const ef = findFeedback(EXERCISE_FEEDBACK, e.exerciseFeedback)
          return (
            <div key={i} className="card">
              <div className="row spread">
                <strong>
                  {ss.size > 1 && <span className="ss-code">{ss.letter}{ss.pos + 1}</span>}
                  {e.name}
                </strong>
                <span className="muted small">
                  {e.sets} × {e.reps}
                </span>
              </div>
              <div className="set-chips">
                {!e.setsLog.some((s) => s.done) && <span className="muted small">Non eseguito</span>}
                {e.setsLog.some((s) => s.done) && e.setsLog.map((s, j) => (
                  <span key={j} className={s.done ? 'chip' : 'chip skipped'}>
                    {s.weight || '–'}kg × {s.reps || '–'}
                    {s.rir != null && <span className="muted"> · RIR {s.rir === 3 ? '3+' : s.rir}</span>}
                    {doneDrops(s).map((d, k) => (
                      <span key={k} className="drop-chip"> ↘ {d.weight || '–'} × {d.reps || '–'}</span>
                    ))}
                  </span>
                ))}
              </div>
              {(wf || ef) && (
                <div className="small">
                  {wf && (
                    <span className="pill">
                      <FbIcon id={wf.id} size={14} /> Peso {wf.label.toLowerCase()}
                    </span>
                  )}{' '}
                  {ef && (
                    <span className="pill">
                      <FbIcon id={ef.id} size={14} /> {ef.label}
                    </span>
                  )}
                </div>
              )}
              {e.comment && <p className="notes">“{e.comment}”</p>}
            </div>
          )
        })}
      </div>

      <button className="btn danger-text wide" onClick={remove}>
        Elimina allenamento
      </button>
    </>
  )
}
