import { useState } from 'react'
import { newWorkout, formatDate, mesoWeek } from '../store.js'

export default function Train({ data, setData, go }) {
  const { programs, active, history } = data
  const [programId, setProgramId] = useState(programs[0]?.id ?? '')
  const program = programs.find((p) => p.id === programId) || programs[0]

  const start = (day) => {
    if (active && !confirm('Hai già un allenamento in corso. Vuoi abbandonarlo e iniziarne uno nuovo?')) return
    setData((d) => ({ ...d, active: newWorkout(program, day) }))
    go('session')
  }

  // Ultima volta che è stato fatto ogni giorno del programma
  const lastDone = (day) => history.find((w) => w.dayId === day.id)

  return (
    <>
      <header className="page-header">
        <h1>Allenati</h1>
      </header>

      {active && (
        <button className="card resume" onClick={() => go('session')}>
          <div>
            <div className="eyebrow">Allenamento in corso</div>
            <strong>
              {active.programName} · {active.dayName}
            </strong>
          </div>
          <span className="pill">Riprendi →</span>
        </button>
      )}

      {programs.length === 0 ? (
        <div className="empty">
          <p>Non hai ancora nessun programma.</p>
          <button className="btn primary" onClick={() => go('programs')}>
            Crea il tuo primo programma
          </button>
        </div>
      ) : (
        <>
          <label className="field">
            <span>Programma</span>
            <select value={program.id} onChange={(e) => setProgramId(e.target.value)}>
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>

          {(() => {
            const mw = mesoWeek(program)
            if (!mw) return null
            return (
              <div className={`card meso-banner ${mw.deload ? 'deload' : ''}`}>
                <div className="meso-week">
                  {Array.from({ length: mw.weeks }, (_, i) => (
                    <span key={i} className={`mw ${i + 1 === mw.week ? 'cur' : ''} ${i + 1 < mw.week ? 'past' : ''} ${program.meso.deload && i + 1 === mw.weeks ? 'dl' : ''}`} />
                  ))}
                </div>
                <strong>{mw.deload ? '🛌 Settimana di scarico' : `Settimana ${mw.week} di ${mw.weeks}`}</strong>
                <span className="muted small">
                  {mw.deload
                    ? 'Metà serie, carichi −10% e RIR 3+: recuperi la fatica accumulata.'
                    : `Mesociclo ${mw.cycle}${program.meso.deload ? ` · scarico alla settimana ${mw.weeks}` : ''}`}
                </span>
              </div>
            )
          })()}

          <h2 className="section-title">Scegli il giorno</h2>
          {program.days.length === 0 && <p className="muted">Questo programma non ha ancora giorni.</p>}
          <div className="list">
            {program.days.map((day) => {
              const last = lastDone(day)
              return (
                <button
                  key={day.id}
                  className="card day-card"
                  onClick={() => start(day)}
                  disabled={day.exercises.length === 0}
                >
                  <div>
                    <strong>{day.name}</strong>
                    <div className="muted small">
                      {day.exercises.length} esercizi
                      {last && ` · ultima volta ${formatDate(last.startedAt)}`}
                    </div>
                    <div className="muted small ellipsis">{day.exercises.map((e) => e.name).join(', ')}</div>
                  </div>
                  <span className="go">▶</span>
                </button>
              )
            })}
          </div>
        </>
      )}
    </>
  )
}
