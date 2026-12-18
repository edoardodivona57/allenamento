import { tr } from '../i18n.js'
import { Play, Check, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { BackupReminder } from '../components.jsx'
import { ConfirmSheet } from '../swipe.jsx'
import { WeekCard } from './Recap.jsx'
import { weekStart } from '../recap.js'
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
  const lastDone = (day) =>
    history.filter((w) => w.dayId === day.id).reduce((m, w) => (!m || w.startedAt > m.startedAt ? w : m), null)

  return (
    <>
      <header className="page-header">
        <h1>{tr('Allenati', 'Train')}</h1>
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
              <span className="eyebrow">{tr('Allenamento in corso', 'Workout in progress')}</span>
            </div>
            <div className="resume-main">
              <div className="resume-text">
                <strong className="resume-day">{active.dayName}</strong>
                <span className="resume-prog ellipsis">{active.programName}</span>
              </div>
              <span className="resume-btn">{tr('Riprendi', 'Resume')} <Play size={14} strokeWidth={2.2} aria-hidden /></span>
            </div>
            <div className="resume-progress">
              <div className="resume-bar">
                <span style={{ width: `${all ? (done / all) * 100 : 0}%` }} />
              </div>
              <span className="small">
                {done}/{all} {tr('serie ·', 'sets ·')} {min < 60 ? `${min} min` : tr('{0} h {1} min', '{0} h {1} min', [Math.floor(min / 60), min % 60])}
              </span>
            </div>
            <div className="resume-actions" onClick={(e) => e.stopPropagation()}>
              <button
                className="btn small"
                onClick={() => {
                  if (done === 0 && !confirm(tr('Nessuna serie completata: salvare comunque l\'allenamento nello storico?', 'No sets completed: save the workout to your history anyway?'))) return
                  const fin = { ...active, finishedAt: new Date().toISOString() }
                  setData((d) => ({ ...d, active: null, history: [fin, ...d.history] }))
                  go('workout', { workoutId: fin.id })
                }}
              >
                <Check size={16} strokeWidth={2.4} aria-hidden /> {tr('Termina e salva', 'Finish and save')}
              </button>
              <button
                className="btn small ghost"
                onClick={() => {
                  if (!confirm(tr('Scartare questo allenamento? I dati inseriti andranno persi.', 'Discard this workout? The data you entered will be lost.'))) return
                  setData((d) => ({ ...d, active: null }))
                }}
              >
                <Trash2 size={16} strokeWidth={2.2} aria-hidden /> {tr('Scarta', 'Discard')}
              </button>
            </div>
          </div>
        )
      })()}

      <WeekCard history={history} go={go} />

      {programs.length === 0 ? (
        <div className="empty">
          <p>{tr('Non hai ancora nessun programma.', 'You don\'t have any programs yet.')}</p>
          <button className="btn primary" onClick={() => go('programs')}>
            {tr('Crea il tuo primo programma', 'Create your first program')}
          </button>
        </div>
      ) : (
        <>
          <label className="field">
            <span>{tr('Programma', 'Program')}</span>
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
                <strong>{mw.deload ? tr('Settimana di scarico', 'Deload week') : tr('Settimana {0} di {1}', 'Week {0} of {1}', [mw.week, mw.weeks])}</strong>
                <span className="muted small">
                  {mw.deload
                    ? tr('Metà serie, carichi −10% e RIR 3+: recuperi la fatica accumulata.', 'Half the sets, loads −10% and RIR 3+: you recover the accumulated fatigue.')
                    : tr('Mesociclo {0}', 'Mesocycle {0}', [mw.cycle]) + (program.meso.deload ? tr(' · scarico alla settimana {0}', ' · deload in week {0}', [mw.weeks]) : '')}
                </span>
              </div>
            )
          })()}

          <h2 className="section-title">{tr('Scegli il giorno', 'Choose the day')}</h2>
          {program.days.length === 0 && <p className="muted">{tr('Questo programma non ha ancora giorni.', 'This program has no days yet.')}</p>}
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
                        <Check size={13} strokeWidth={3} aria-hidden /> {tr('Fatto', 'Done')}
                      </span>
                    )}
                    <strong>{day.name}</strong>
                    <div className="muted small">
                      {day.exercises.length} {tr('esercizi', 'exercises')}
                      {last && !doneWeek && tr(' · ultima volta {0}', ' · last time {0}', [formatDate(last.startedAt)])}
                    </div>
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
          title={tr('Iniziare {0}?', 'Start {0}?', [pending.name])}
          message={
            active
              ? tr('Hai già un allenamento in corso ({0}): verrà abbandonato e i dati inseriti andranno persi.', 'You already have a workout in progress ({0}): it will be abandoned and the data entered will be lost.', [active.dayName])
              : tr('{0} · {1} esercizi', '{0} · {1} exercises', [program.name, pending.exercises.length])
          }
          confirmLabel={tr("Inizia allenamento", 'Start workout')}
          icon={Play}
          tone={active ? 'danger' : 'primary'}
          onConfirm={() => start(pending)}
          onClose={() => setPending(null)}
        />
      )}
    </>
  )
}
