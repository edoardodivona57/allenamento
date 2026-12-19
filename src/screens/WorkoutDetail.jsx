import { showW, wUnit } from '../i18n.js'
import { exName } from '../exercises.js'
import { tr } from '../i18n.js'
import { useState } from 'react'
import { CalendarDays, Pencil, X } from 'lucide-react'
import { SubHeader } from '../components.jsx'
import { changesOf } from './SessionEditSheet.jsx'
import { FbIcon } from '../icons.jsx'
import { supersetInfo, doneDrops } from '../techniques.js'
import { WEIGHT_FEEDBACK, EXERCISE_FEEDBACK, findFeedback, formatDate, formatWorkoutDuration } from '../store.js'

export default function WorkoutDetail({ data, setData, go, workoutId, back }) {
  // Torna da dove sei arrivato (Storico, Allenati o Recap)
  const goBack = () => (back ? go(back.name, back) : go('history'))
  const w = data.history.find((h) => h.id === workoutId)
  const [editDate, setEditDate] = useState(false) // (gli hook prima di ogni return)
  if (!w) {
    return (
      <div className="empty">
        <p>{tr('Allenamento non trovato.', 'Workout not found.')}</p>
        <button className="btn" onClick={goBack}>
          {tr('Torna allo storico', 'Back to history')}
        </button>
      </div>
    )
  }

  // Sposta l'allenamento a un'altra data/ora: tutti gli orari (inizio, fine, serie) slittano dello stesso intervallo
  const moveTo = (when) => {
    const delta = when - new Date(w.startedAt)
    const sh = (iso) => (iso ? new Date(new Date(iso).getTime() + delta).toISOString() : iso)
    const moved = {
      ...w,
      startedAt: sh(w.startedAt),
      finishedAt: sh(w.finishedAt),
      lastActivityAt: sh(w.lastActivityAt),
      exercises: w.exercises.map((e) => ({
        ...e,
        setsLog: e.setsLog.map((x) => ({ ...x, doneAt: sh(x.doneAt), drops: x.drops?.map((d) => ({ ...d, doneAt: sh(d.doneAt) })) })),
      })),
    }
    setData((d) => ({
      ...d,
      history: d.history.map((h) => (h.id === w.id ? moved : h)).sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1)),
    }))
  }

  const remove = () => {
    if (!confirm(tr('Eliminare questo allenamento dallo storico?', 'Delete this workout from your history?'))) return
    setData((d) => ({ ...d, history: d.history.filter((h) => h.id !== workoutId) }))
    go('history')
  }

  return (
    <>
      <SubHeader title={tr("Allenamento", 'Workout')} onBack={goBack} />
      <button className="date-edit" onClick={() => setEditDate(true)}>
        <span className="eyebrow">{formatDate(w.startedAt)}</span>
        <Pencil size={14} strokeWidth={2.2} aria-hidden />
      </button>
      <h1>{w.dayName}</h1>
      <p className="muted">
        {w.programName} · {formatWorkoutDuration(w, w.finishedAt)}
      </p>
      {w.autoClosed && <p className="muted small">{tr('Chiuso automaticamente dopo 10 minuti di inattività: la fine è l\'ultima attività registrata.', 'Closed automatically after 10 minutes of inactivity: the end is the last recorded activity.')}</p>}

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
                  {exName(e.name)}
                  {e.original && <span className="once-badge mini">{tr('Solo oggi', 'Today only')}</span>}
                  {e.extra && <span className="once-badge mini extra-badge">{tr('Extra', 'Extra')}</span>}
                </strong>
                <span className="muted small">
                  {e.sets} × {e.reps}
                </span>
              </div>
              {e.original && <div className="muted small once-detail"><span className="once-list">{changesOf(e).map((c) => <span key={c.k}>{c.text}</span>)}</span></div>}
              <div className="set-chips">
                {!e.setsLog.some((s) => s.done) && <span className="muted small">{tr('Non eseguito', 'Not performed')}</span>}
                {e.setsLog.some((s) => s.done) && e.setsLog.map((s, j) => (
                  <span key={j} className={s.done ? 'chip' : 'chip skipped'}>
                    {showW(s.weight) || '–'}{wUnit()} × {s.reps || '–'}
                    {s.rir != null && <span className="muted"> {tr('· RIR', '· RIR')} {s.rir === 3 ? '3+' : s.rir}</span>}
                    {doneDrops(s).map((d, k) => (
                      <span key={k} className="drop-chip"> ↘ {showW(d.weight) || '–'} × {d.reps || '–'}</span>
                    ))}
                  </span>
                ))}
              </div>
              {(wf || ef) && (
                <div className="small">
                  {wf && (
                    <span className="pill">
                      <FbIcon id={wf.id} size={14} /> {tr('Peso {0}', 'Weight: {0}', [wf.label.toLowerCase()])}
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
        {tr('Elimina allenamento', 'Delete workout')}
      </button>
      {editDate && <DateSheet iso={w.startedAt} onSave={moveTo} onClose={() => setEditDate(false)} />}
    </>
  )
}

const pad = (n) => String(n).padStart(2, '0')

function DateSheet({ iso, onSave, onClose }) {
  const d0 = new Date(iso)
  const [date, setDate] = useState(`${d0.getFullYear()}-${pad(d0.getMonth() + 1)}-${pad(d0.getDate())}`)
  const [time, setTime] = useState(`${pad(d0.getHours())}:${pad(d0.getMinutes())}`)
  const when = new Date(`${date}T${time || '00:00'}`)
  const valid = !isNaN(when) && when <= new Date()
  const now = new Date()
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}` // data locale, non UTC
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        <div className="sheet-head">
          <h2>{tr('Cambia data', 'Change date')}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={tr("Chiudi", 'Close')}>
            <X size={20} strokeWidth={2.2} aria-hidden />
          </button>
        </div>
        <p className="muted small">
          {tr('Utile se hai registrato l\'allenamento in un altro giorno. La durata resta uguale: si spostano inizio, fine e orari delle serie. Recap e statistiche si aggiornano.', 'Useful if you logged the workout on another day. The duration stays the same: start, end and set times shift. Recap and stats update.')}
        </p>
        <div className="date-fields">
          <label className="field">
            <span>{tr('Giorno', 'Day')}</span>
            <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="field">
            <span>{tr('Ora di inizio', 'Start time')}</span>
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
        </div>
        {!valid && <p className="small" style={{ color: 'var(--danger)' }}>{tr('Scegli una data che non sia nel futuro.', 'Choose a date that isn\'t in the future.')}</p>}
        <button
          className="btn primary wide"
          disabled={!valid}
          onClick={() => {
            onSave(when)
            onClose()
          }}
        >
          <CalendarDays size={18} strokeWidth={2.2} aria-hidden /> {tr('Salva data', 'Save date')}
        </button>
      </div>
    </div>
  )
}
