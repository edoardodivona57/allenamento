import { Check, ChevronLeft, ChevronRight, Flame, StickyNote, Timer } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  RIR_OPTIONS,
  WEIGHT_FEEDBACK,
  EXERCISE_FEEDBACK,
  findFeedback,
  lastPerformance,
  formatDate,
  formatDuration,
} from '../store.js'
import { FbIcon, fbColor } from '../icons.jsx'
import { suggestProgression, warmupSets, roundTo, fmtKg } from '../progression.js'

// Suono di fine recupero (Web Audio: va "sbloccato" da un tocco, cioè quando parte il timer)
let audioCtx = null
const unlockAudio = () => {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)()
    if (audioCtx.state === 'suspended') audioCtx.resume()
  } catch {
    /* audio non disponibile */
  }
}
const beep = () => {
  if (!audioCtx) return
  ;[0, 0.25, 0.5].forEach((t, i) => {
    const o = audioCtx.createOscillator()
    const g = audioCtx.createGain()
    o.frequency.value = i === 2 ? 1320 : 880
    g.gain.setValueAtTime(0.0001, audioCtx.currentTime + t)
    g.gain.exponentialRampToValueAtTime(0.4, audioCtx.currentTime + t + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + t + 0.18)
    o.connect(g).connect(audioCtx.destination)
    o.start(audioCtx.currentTime + t)
    o.stop(audioCtx.currentTime + t + 0.2)
  })
}

function useRestTimer() {
  const [endsAt, setEndsAt] = useState(null)
  const [total, setTotal] = useState(0)
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!endsAt) return
    const t = setInterval(() => {
      const n = Date.now()
      setNow(n)
      if (n >= endsAt) {
        navigator.vibrate?.([200, 100, 200])
        beep()
        setEndsAt(null)
      }
    }, 250)
    return () => clearInterval(t)
  }, [endsAt])
  const left = endsAt ? Math.max(0, Math.ceil((endsAt - now) / 1000)) : 0
  return {
    left,
    total,
    running: !!endsAt,
    start: (sec) => {
      if (sec > 0) {
        unlockAudio()
        setNow(Date.now())
        setTotal(sec)
        setEndsAt(Date.now() + sec * 1000)
      }
    },
    add: (sec) => {
      setEndsAt((e) => (e ? Math.max(Date.now() + 1000, e + sec * 1000) : e))
      setTotal((t) => Math.max(1, t + sec))
    },
    stop: () => setEndsAt(null),
  }
}

const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

function FeedbackPicker({ options, value, onChange, showHint }) {
  return (
    <div className={showHint ? 'feedback' : 'feedback stacked'}>
      {options.map((o) => {
        const on = value === o.id
        return (
          <button
            key={o.id}
            className={on ? 'fb selected' : 'fb'}
            style={on ? { '--fc': fbColor(o.id) } : undefined}
            onClick={() => onChange(on ? null : o.id)}
          >
            <FbIcon id={o.id} size={18} colored={on} />
            <span className="fb-text">
              <span className="fb-label">{o.label}</span>
              {showHint && <span className="fb-hint">{o.hint}</span>}
            </span>
          </button>
        )
      })}
    </div>
  )
}

function ExercisePage({ ex, index, total, history, deload, onChange, onSetDone, autoRest, onToggleAuto }) {
  const last = lastPerformance(history, ex.name)
  const lastSets = last?.exercise.setsLog ?? []
  const [showWarmup, setShowWarmup] = useState(false)
  let sugg = suggestProgression(ex, last)
  if (sugg && deload) {
    const w = roundTo(sugg.weight * 0.9)
    sugg = { kind: 'deload', weight: w, label: `${fmtKg(w)} kg`, reason: 'Settimana di scarico: circa −10% di carico, metà serie, resta lontano dal cedimento (RIR 3+).' }
  }

  const setField = (i, patch) =>
    onChange({ ...ex, setsLog: ex.setsLog.map((s, j) => (j === i ? { ...s, ...patch } : s)) })

  // Peso suggerito: quello della serie precedente di oggi, altrimenti quello dell'ultima volta
  const suggestedWeight = (i) => {
    for (let j = i - 1; j >= 0; j--) if (ex.setsLog[j].weight !== '') return ex.setsLog[j].weight
    if (sugg) return String(sugg.weight)
    if (lastSets[i]?.weight) return lastSets[i].weight
    return [...lastSets].reverse().find((s) => s.weight !== '')?.weight ?? ''
  }
  const targetReps = /^\d+$/.test(String(ex.reps).trim()) ? String(ex.reps).trim() : ''

  const toggleDone = (i) => {
    const s = ex.setsLog[i]
    if (s.done) return setField(i, { done: false, doneAt: null })
    setField(i, {
      done: true,
      doneAt: new Date().toISOString(),
      weight: s.weight !== '' ? s.weight : suggestedWeight(i),
      reps: s.reps !== '' ? s.reps : targetReps,
    })
    onSetDone()
  }

  const lastWeightFb = last && findFeedback(WEIGHT_FEEDBACK, last.exercise.weightFeedback)
  const lastExFb = last && findFeedback(EXERCISE_FEEDBACK, last.exercise.exerciseFeedback)

  return (
    <div className="page-inner">
      <div className="eyebrow">
        Esercizio {index + 1} di {total}
      </div>
      <h2 className="ex-name">{ex.name || 'Esercizio'}</h2>
      <div className="target">
        <span className="target-chip">
          <span className="grad-text">{ex.setsLog.length}</span>
          <span className="muted small">serie</span>
        </span>
        <span className="target-chip">
          <span className="grad-text">{ex.reps || '?'}</span>
          <span className="muted small">reps</span>
        </span>
        {ex.rirTarget !== '' && ex.rirTarget != null && (
          <span className="target-chip">
            <span className="grad-text">{ex.rirTarget}</span>
            <span className="muted small">RIR</span>
          </span>
        )}
        {Number(ex.rest) > 0 && <span className="pill"><Timer size={13} strokeWidth={2.2} aria-hidden /> {mmss(Number(ex.rest))}</span>}
      </div>
      {ex.notes && <p className="notes"><StickyNote size={15} strokeWidth={2.2} aria-hidden /> {ex.notes}</p>}

      {last && (
        <div className="last-time">
          <div className="eyebrow">Ultima volta · {formatDate(last.workout.startedAt)}</div>
          <div>
            {last.exercise.setsLog
              .filter((s) => s.weight !== '' || s.reps !== '')
              .map((s) => `${s.weight || '–'}kg×${s.reps || '–'}`)
              .join('  ·  ') || '—'}
          </div>
          {(lastWeightFb || lastExFb || last.exercise.comment) && (
            <div className="muted small">
              {lastWeightFb && (
                <span className="inline-fb">
                  <FbIcon id={lastWeightFb.id} size={14} /> {lastWeightFb.label} → {lastWeightFb.hint.toLowerCase()}
                </span>
              )}
              {lastExFb && (
                <span className="inline-fb">
                  <FbIcon id={lastExFb.id} size={14} /> {lastExFb.label}
                </span>
              )}
              {last.exercise.comment && `“${last.exercise.comment}”`}
            </div>
          )}
        </div>
      )}

      {sugg && (
        <div className={`sugg sugg-${sugg.kind}`}>
          <span className="sugg-icon">{{ up: '↑', down: '↓', same: '→', deload: '↓' }[sugg.kind]}</span>
          <div className="sugg-body">
            <div className="eyebrow">Carico consigliato oggi</div>
            <b>{sugg.label}</b>
            <span className="small">{sugg.reason}</span>
          </div>
          {ex.setsLog.some((st) => st.weight === '' && !st.done) && (
            <button
              className="btn small"
              onClick={() =>
                onChange({
                  ...ex,
                  setsLog: ex.setsLog.map((st) => (st.weight === '' && !st.done ? { ...st, weight: String(sugg.weight) } : st)),
                })
              }
            >
              Applica
            </button>
          )}
        </div>
      )}

      {warmupSets(ex.setsLog.find((st) => st.weight !== '')?.weight || sugg?.weight).length > 0 && (
        <div className="warmup">
          <button className="warmup-toggle" onClick={() => setShowWarmup(!showWarmup)}>
            <span className="ic-label"><Flame size={16} strokeWidth={2.2} aria-hidden /> Riscaldamento</span>
            <span className="muted small">{showWarmup ? 'Nascondi' : '3 serie di avvicinamento'}</span>
          </button>
          {showWarmup && (
            <div className="warmup-list">
              {warmupSets(ex.setsLog.find((st) => st.weight !== '')?.weight || sugg?.weight).map((w, i) => (
                <div key={i} className="warmup-row">
                  <span className="muted">{w.pct}%</span>
                  <b>{fmtKg(w.weight)} kg</b>
                  <span>× {w.reps}</span>
                </div>
              ))}
              <span className="muted small">Recupero breve (60-90 s), senza affaticarti. Non contano come serie allenanti.</span>
            </div>
          )}
        </div>
      )}

      <div className="sets">
        <div className="set-row head">
          <span>Serie</span>
          <span>Peso (kg)</span>
          <span>Reps</span>
          <span></span>
        </div>
        {ex.setsLog.map((s, i) => (
          <div key={i} className={s.done ? 'set-row done' : 'set-row'}>
            <span className="set-num">{i + 1}</span>
            <input
              type="number"
              inputMode="decimal"
              step="0.5"
              value={s.weight}
              placeholder={suggestedWeight(i) || '–'}
              onChange={(e) => setField(i, { weight: e.target.value })}
            />
            <input
              type="number"
              inputMode="numeric"
              value={s.reps}
              placeholder={ex.reps || '–'}
              onChange={(e) => setField(i, { reps: e.target.value })}
            />
            <button className="check" onClick={() => toggleDone(i)} aria-label="Serie fatta">
              {s.done ? <Check size={18} strokeWidth={3} aria-hidden /> : ''}
            </button>
            {s.done && (
              <div className="rir-row">
                <span className="rir-q">Reps in riserva</span>
                {RIR_OPTIONS.map((o) => (
                  <button
                    key={o.v}
                    className={s.rir === o.v ? 'rir on' : 'rir'}
                    style={{ '--c': o.color }}
                    title={o.text}
                    onClick={() => setField(i, { rir: s.rir === o.v ? null : o.v })}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
        <div className="row set-actions">
          <button className="auto-toggle" onClick={onToggleAuto} aria-pressed={autoRest}>
            <span className={`switch small-switch ${autoRest ? 'on' : ''}`}>
              <span />
            </span>
            <span className="small">Recupero automatico</span>
          </button>
          <button
            className="btn small"
            onClick={() => onChange({ ...ex, setsLog: [...ex.setsLog, { weight: '', reps: '', done: false, rir: null }] })}
          >
            + Serie
          </button>
          {ex.setsLog.length > 1 && (
            <button className="btn small" onClick={() => onChange({ ...ex, setsLog: ex.setsLog.slice(0, -1) })}>
              − Serie
            </button>
          )}
        </div>
      </div>

      <h3 className="fb-title">Com'era il peso?</h3>
      <FeedbackPicker
        options={WEIGHT_FEEDBACK}
        value={ex.weightFeedback}
        onChange={(v) => onChange({ ...ex, weightFeedback: v })}
        showHint
      />

      <h3 className="fb-title">Come è andato l'esercizio?</h3>
      <FeedbackPicker
        options={EXERCISE_FEEDBACK}
        value={ex.exerciseFeedback}
        onChange={(v) => onChange({ ...ex, exerciseFeedback: v })}
      />

      <textarea
        className="comment"
        rows={2}
        value={ex.comment}
        placeholder="Commento (sensazioni, tecnica, cosa cambiare...)"
        onChange={(e) => onChange({ ...ex, comment: e.target.value })}
      />
    </div>
  )
}

export default function Session({ data, setData, go }) {
  const w = data.active
  const scroller = useRef(null)
  const [page, setPage] = useState(0)
  const timer = useRestTimer()
  const autoRest = data.settings?.autoRest !== false // attivo di default
  const total = w.exercises.length

  const onScroll = () => {
    const el = scroller.current
    const next = Math.round(el.scrollLeft / el.clientWidth)
    if (next !== page) {
      setPage(next)
      setData((d) => (d.active ? { ...d, active: { ...d.active, lastActivityAt: new Date().toISOString() } } : d))
    }
  }
  const goTo = (i) => {
    const el = scroller.current
    el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' })
  }

  const updateExercise = (i, ex) =>
    setData((d) => ({
      ...d,
      active: {
        ...d.active,
        lastActivityAt: new Date().toISOString(),
        exercises: d.active.exercises.map((e, j) => (j === i ? ex : e)),
      },
    }))

  const finish = () => {
    const done = { ...w, finishedAt: new Date().toISOString() }
    setData((d) => ({ ...d, active: null, history: [done, ...d.history] }))
    go('workout', { workoutId: done.id })
  }
  const discard = () => {
    if (!confirm('Annullare questo allenamento? I dati inseriti andranno persi.')) return
    setData((d) => ({ ...d, active: null }))
    go('train')
  }

  const doneSets = w.exercises.reduce((n, e) => n + e.setsLog.filter((s) => s.done).length, 0)
  const allSets = w.exercises.reduce((n, e) => n + e.setsLog.length, 0)

  return (
    <div className="session">
      <header className="session-header">
        <button className="back" onClick={() => go('train')}>
          <ChevronLeft size={18} strokeWidth={2.2} aria-hidden /> Esci
        </button>
        <div className="session-title">
          <strong>{w.dayName}</strong>
          <span className="muted small">
            {w.programName}
            {w.mesoWeek ? ` · sett. ${w.mesoWeek}` : ''}
            {w.deload ? ' · scarico' : ''}
          </span>
        </div>
        <span className="progress-ring">
          {doneSets}/{allSets}
        </span>
      </header>

      <div className="dots">
        {w.exercises.map((e, i) => {
          const complete = e.setsLog.every((s) => s.done)
          return (
            <button
              key={i}
              className={`dot ${i === page ? 'current' : ''} ${complete ? 'complete' : ''}`}
              onClick={() => goTo(i)}
              aria-label={e.name}
            />
          )
        })}
        <button className={`dot end ${page === total ? 'current' : ''}`} onClick={() => goTo(total)} aria-label="Fine" />
      </div>

      <div className="pager" ref={scroller} onScroll={onScroll}>
        {w.exercises.map((ex, i) => (
          <section className="page" key={i}>
            <ExercisePage
              ex={ex}
              index={i}
              total={total}
              history={data.history}
              deload={!!w.deload}
              onChange={(next) => updateExercise(i, next)}
              onSetDone={() => autoRest && timer.start(Number(ex.rest) || 0)}
              autoRest={autoRest}
              onToggleAuto={() => setData((d) => ({ ...d, settings: { ...d.settings, autoRest: !autoRest } }))}
            />
          </section>
        ))}
        <section className="page">
          <div className="page-inner summary">
            <h2>Fine allenamento</h2>
            <p className="muted">
              {doneSets} serie su {allSets} completate · {formatDuration(w.startedAt, new Date().toISOString())}
            </p>
            <ul className="summary-list">
              {w.exercises.map((e, i) => {
                const fb = findFeedback(EXERCISE_FEEDBACK, e.exerciseFeedback)
                return (
                  <li key={i} onClick={() => goTo(i)}>
                    <span>{e.name}</span>
                    <span className="muted">
                      {e.setsLog.filter((s) => s.done).length}/{e.setsLog.length} {fb && <FbIcon id={fb.id} size={14} />}
                    </span>
                  </li>
                )
              })}
            </ul>
            <button className="btn primary wide" onClick={finish}>
              Salva e termina
            </button>
            <button className="btn danger-text wide" onClick={discard}>
              Annulla allenamento
            </button>
          </div>
        </section>
      </div>

      <footer className="session-footer">
        {timer.running ? (
          <div className="timer">
            <span className="timer-fill" style={{ width: `${(timer.left / (timer.total || 1)) * 100}%` }} />
            <span>Recupero</span>
            <strong>{mmss(timer.left)}</strong>
            <button className="btn small" onClick={() => timer.add(-15)}>
              −15
            </button>
            <button className="btn small" onClick={() => timer.add(15)}>
              +15
            </button>
            <button className="btn small" onClick={timer.stop}>
              Salta
            </button>
          </div>
        ) : (
          <div className="nav-buttons">
            <button className="btn nav-sq" disabled={page === 0} onClick={() => goTo(page - 1)} aria-label="Precedente">
              <ChevronLeft size={22} strokeWidth={2.2} aria-hidden />
            </button>
            <button
              className="btn timer-start"
              onClick={() => timer.start(Number(w.exercises[Math.min(page, total - 1)]?.rest) || 90)}
            >
              <Timer size={17} strokeWidth={2.2} aria-hidden /> Recupero {mmss(Number(w.exercises[Math.min(page, total - 1)]?.rest) || 90)}
            </button>
            <button className="btn primary" disabled={page === total} onClick={() => goTo(page + 1)}>
              {page === total - 1 ? 'Fine' : 'Avanti'} <ChevronRight size={18} strokeWidth={2.2} aria-hidden />
            </button>
          </div>
        )}
      </footer>
    </div>
  )
}
