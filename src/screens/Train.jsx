import { Play, Check, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { BackupReminder } from '../components.jsx'
import { ConfirmSheet } from '../swipe.jsx'
import { WeekCard } from './Recap.jsx'
import { weekStart, WEEKDAYS_LONG, weekdayIndex } from '../recap.js'
import { newWorkout, formatDate, mesoWeek } from '../store.js'

export default function Train({ data, setData, go }) {
  const { programs, active, history } = data
  const [programId, setProgramId] = useState(programs[0]?.id ?? '')
  const program = programs.find((p) => p.id === programId) || programs[0]

  // Giorno scelto in attesa di conferma prima di partire
  const [pending, setPending] = useState(null)

  const start = (day) => {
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
      <BackupReminder data={data} setData={setData} />

      {active && (() => {
        const done = active.exercises.reduce((n, e) => n + e.setsLog.filter((x) => x.done).length, 0)
        const all = active.exercises.reduce((n, e) => n + e.setsLog.length, 0)
        const min = Math.max(0, Math.round((Date.now() - new Date(active.startedAt)) / 60000))
        return (
          <div className="card resume" role="button" tabIndex={0} onClick={() => go('session')}>
            <div className="resume-top">
              <span className="live-dot" />
              <span className="eyebrow">Allenamento in corso</span>
            </div>
            <div className="resume-main">
              <div className="resume-text">
                <strong className="resume-day">{active.dayName}</strong>
                <span className="resume-prog ellipsis">{active.programName}</span>
              </div>
              <span className="resume-btn">Riprendi <Play size={14} strokeWidth={2.2} aria-hidden /></span>
            </div>
            <div className="resume-progress">
              <div className="resume-bar">
                <span style={{ width: `${all ? (done / all) * 100 : 0}%` }} />
              </div>
              <span className="small">
                {done}/{all} serie · {min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`}
              </span>
            </div>
            <div className="resume-actions" onClick={(e) => e.stopPropagation()}>
              <button
                className="btn small"
                onClick={() => {
                  if (done === 0 && !confirm('Nessuna serie completata: salvare comunque l\'allenamento nello storico?')) return
                  const fin = { ...active, finishedAt: new Date().toISOString() }
                  setData((d) => ({ ...d, active: null, history: [fin, ...d.history] }))
                  go('workout', { workoutId: fin.id })
                }}
              >
                <Check size={16} strokeWidth={2.4} aria-hidden /> Termina e salva
              </button>
              <button
                className="btn small ghost"
                onClick={() => {
                  if (!confirm('Scartare questo allenamento? I dati inseriti andranno persi.')) return
                  setData((d) => ({ ...d, active: null }))
                }}
              >
                <Trash2 size={16} strokeWidth={2.2} aria-hidden /> Scarta
              </button>
            </div>
          </div>
        )
      })()}

      <WeekCard history={history} go={go} />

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
                <strong>{mw.deload ? 'Settimana di scarico' : `Settimana ${mw.week} di ${mw.weeks}`}</strong>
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
            {program.days
              .map((day) => {
                const last = lastDone(day)
                return { day, last, doneWeek: !!last && new Date(last.startedAt) >= weekStart(new Date()) }
              })
              // I giorni già fatti questa settimana vanno in fondo (restano ripetibili)
              .sort((a, b) => a.doneWeek - b.doneWeek)
              .map(({ day, last, doneWeek }) => {
              return (
                <button
                  key={day.id}
                  className={`card day-card ${doneWeek ? 'done-week' : ''}`}
                  onClick={() => setPending(day)}
                  disabled={day.exercises.length === 0}
                >
                  <div>
                    {doneWeek && (
                      <span className="done-tag">
                        <Check size={13} strokeWidth={3} aria-hidden /> Fatto {WEEKDAYS_LONG[weekdayIndex(last.startedAt)].toLowerCase()} {new Date(last.startedAt).getDate()}
                      </span>
                    )}
                    <strong>{day.name}</strong>
                    <div className="muted small">
                      {day.exercises.length} esercizi
                      {last && !doneWeek && ` · ultima volta ${formatDate(last.startedAt)}`}
                    </div>
                    <div className="muted small ellipsis">{day.exercises.map((e) => e.name).join(', ')}</div>
                  </div>
                  <span className="go"><Play size={16} strokeWidth={2.2} aria-hidden /></span>
                </button>
              )
            })}
          </div>
        </>
      )}

      {pending && (
        <ConfirmSheet
          title={`Iniziare ${pending.name}?`}
          message={
            active
              ? `Hai già un allenamento in corso (${active.dayName}): verrà abbandonato e i dati inseriti andranno persi.`
              : `${program.name} · ${pending.exercises.length} esercizi`
          }
          confirmLabel="Inizia allenamento"
          icon={Play}
          tone={active ? 'danger' : 'primary'}
          onConfirm={() => start(pending)}
          onClose={() => setPending(null)}
        />
      )}
    </>
  )
}
