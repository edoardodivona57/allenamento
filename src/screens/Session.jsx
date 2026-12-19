import { tr } from '../i18n.js'
import { Check, ChevronLeft, ChevronRight, CornerDownRight, Flame, Link2, Pencil, Plus, StickyNote, Timer, TrendingDown } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { EXERCISE_LIBRARY, exName } from '../exercises.js'
import {
  RIR_OPTIONS,
  WEIGHT_FEEDBACK,
  EXERCISE_FEEDBACK,
  findFeedback,
  lastPerformance,
  formatDate,
  formatWorkoutDuration,
  newExtraExercise,
} from '../store.js'
import { FbIcon, fbColor } from '../icons.jsx'
import { suggestProgression, warmupSets, roundTo, fmtKg, kgLabel } from '../progression.js'
import { UnitInput } from '../components.jsx'
import { wUnit } from '../i18n.js'
import SessionEditSheet, { changesOf } from './SessionEditSheet.jsx'
import { restSoundOn } from '../restSound.js'
import { useRestTimer } from '../restTimer.js'
import { restPushOn, saveRestInfo } from '../restPush.js'
import { addSet, removeSet, dropCount, dropPct, dropWeight, doneDrops, supersetInfo, nextInSuperset, isBackoff, backoffPct, backoffReps, backoffWeight } from '../techniques.js'

const groupsOfDots = (info) => [...new Set(info.map((x) => x.group))]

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

// "Ultima volta": una capsula per serie (peso grande, reps sotto); i drop in arancio subito dopo la loro serie
function LastCapsules({ sets, backoff }) {
  const caps = []
  sets.forEach((s, i) => {
    if (s.weight === '' && s.reps === '' && !doneDrops(s).length) return
    // peso copiato in automatico su una serie mai fatta: non è un dato reale
    if (s.autoWeight && !s.done && s.reps === '' && !doneDrops(s).length) return
    caps.push({ key: `s${i}`, label: backoff ? (i === 0 ? tr('Top', 'Top') : `B${i}`) : `S${i + 1}`, weight: s.weight, reps: s.reps })
    doneDrops(s).forEach((d, k) => caps.push({ key: `s${i}d${k}`, label: `D${k + 1}`, weight: d.weight, reps: d.reps, drop: true }))
  })
  if (!caps.length) return <div className="muted small">{tr('Nessun dato registrato', 'No data recorded')}</div>
  return (
    <div className="last-caps">
      {caps.map((c) => (
        <div key={c.key} className={`last-cap${c.drop ? ' drop' : ''}`}>
          <span className="lc-label">{c.label}</span>
          <span className="lc-w">{c.weight !== '' && c.weight != null ? fmtKg(Number(c.weight)) : '–'}</span>
          <span className="lc-r">× {c.reps !== '' && c.reps != null ? c.reps : '–'}</span>
        </div>
      ))}
    </div>
  )
}

function ExercisePage({ ex, index, total, history, deload, ss, ssNames, onGoTo, onChange, onEdit, onSetDone, autoRest, onToggleAuto }) {
  const changes = changesOf(ex)
  const last = lastPerformance(history, ex.name)
  const lastSets = last?.exercise.setsLog ?? []
  const [showWarmup, setShowWarmup] = useState(false)
  let sugg = suggestProgression(ex, last)
  if (sugg && deload) {
    const w = roundTo(sugg.weight * 0.9)
    sugg = { kind: 'deload', weight: w, label: kgLabel(w), reason: tr('Settimana di scarico: circa −10% di carico, metà serie, resta lontano dal cedimento (RIR 3+).', 'Deload week: about −10% load, half the sets, stay far from failure (RIR 3+).') }
  }

  const setField = (i, patch) =>
    onChange({ ...ex, setsLog: ex.setsLog.map((s, j) => (j === i ? { ...s, ...patch } : s)) })

  // Peso suggerito: quello della serie precedente di oggi, altrimenti quello dell'ultima volta
  const bo = isBackoff(ex)
  const suggestedWeight = (i) => {
    if (bo && i > 0) {
      // backoff: come la backoff precedente se l'hai cambiata, altrimenti top set − backoffPct%
      if (i > 1 && ex.setsLog[i - 1].weight !== '') return ex.setsLog[i - 1].weight
      return backoffWeight(ex.setsLog[0].weight !== '' ? ex.setsLog[0].weight : suggestedWeight(0), backoffPct(ex)) || lastSets[i]?.weight || ''
    }
    if (bo && i === 0) {
      if (sugg) return String(sugg.weight)
      return lastSets[0]?.weight ?? ''
    }
    for (let j = i - 1; j >= 0; j--) if (ex.setsLog[j].weight !== '') return ex.setsLog[j].weight
    if (sugg) return String(sugg.weight)
    if (lastSets[i]?.weight) return lastSets[i].weight
    return [...lastSets].reverse().find((s) => s.weight !== '')?.weight ?? ''
  }
  // Peso scritto su una serie: viene copiato sulle serie successive non ancora fatte
  // che sono vuote o che avevano già un peso copiato (autoWeight), fino alla prima scelta da te. Se poi la spunti senza
  // modificarlo, quel peso diventa effettivo. Nel backoff il top set dà il peso −backoffPct%.
  const setWeight = (i, value) => {
    const copied = bo && i === 0 ? (value === '' ? '' : String(backoffWeight(value, backoffPct(ex)) || '')) : value
    let stop = false // la copia si ferma alla prima serie con un peso scelto da te o già fatta
    onChange({
      ...ex,
      setsLog: ex.setsLog.map((s, j) => {
        if (j === i) return { ...s, weight: value, autoWeight: false }
        if (j < i || stop) return s
        if (s.done || !(s.weight === '' || s.autoWeight)) { stop = true; return s }
        return { ...s, weight: copied, autoWeight: copied !== '' }
      }),
    })
  }
  const repsFor = (i) => (bo && i > 0 ? backoffReps(ex) : ex.reps)
  const targetRepsFor = (i) => (/^\d+$/.test(String(repsFor(i)).trim()) ? String(repsFor(i)).trim() : '')

  const toggleDone = (i) => {
    const s = ex.setsLog[i]
    if (s.done) return setField(i, { done: false, doneAt: null })
    const hasDrops = s.drops?.length > 0
    setField(i, {
      done: true,
      doneAt: new Date().toISOString(),
      weight: s.weight !== '' ? s.weight : suggestedWeight(i),
      autoWeight: false,
      reps: s.reps !== '' ? s.reps : targetRepsFor(i),
      // la serie di un drop set è a cedimento
      ...(hasDrops && s.rir == null ? { rir: 0 } : {}),
    })
    // con i drop il recupero parte solo dopo l'ultima riduzione
    if (!hasDrops) onSetDone()
  }

  // Drop set: peso suggerito = peso precedente − dropPct%, oppure quello dell'ultima volta
  const pct = dropPct(ex)
  const dropSuggested = (i, k) => {
    const s = ex.setsLog[i]
    const prev = k === 0 ? (s.weight !== '' ? s.weight : suggestedWeight(i)) : s.drops[k - 1].weight || dropSuggested(i, k - 1)
    return dropWeight(prev, pct) || lastSets[i]?.drops?.[k]?.weight || ''
  }
  const setDrop = (i, k, patch) =>
    setField(i, { drops: ex.setsLog[i].drops.map((d, j) => (j === k ? { ...d, ...patch } : d)) })
  const toggleDrop = (i, k) => {
    const d = ex.setsLog[i].drops[k]
    if (d.done) return setDrop(i, k, { done: false, doneAt: null })
    setDrop(i, k, { done: true, doneAt: new Date().toISOString(), weight: d.weight !== '' ? d.weight : dropSuggested(i, k) })
    if (k === ex.setsLog[i].drops.length - 1) onSetDone()
  }

  const lastWeightFb = last && findFeedback(WEIGHT_FEEDBACK, last.exercise.weightFeedback)
  const lastExFb = last && findFeedback(EXERCISE_FEEDBACK, last.exercise.exerciseFeedback)

  return (
    <div className="page-inner">
      <div className="eyebrow">
        {tr('Esercizio', 'Exercise')} {index + 1} {tr('di', 'of')} {total}
      </div>
      <div className="ex-title">
        <h2 className="ex-name">{exName(ex.name) || tr('Esercizio', 'Exercise')}</h2>
        <button className="icon-btn ex-edit" onClick={onEdit} aria-label={ex.extra ? tr('Modifica esercizio extra', 'Edit extra exercise') : tr("Modifica solo per oggi", 'Edit for today only')}>
          <Pencil size={18} strokeWidth={2.2} aria-hidden />
        </button>
      </div>
      {ex.extra && (
        <button className="once-banner extra-banner" onClick={onEdit}>
          <span className="once-badge extra-badge">{tr('Extra', 'Extra')}</span>
          <span className="once-list"><span>{tr('Aggiunto oggi, fuori programma', 'Added today, not in the program')}</span></span>
        </button>
      )}
      {changes.length > 0 && (
        <button className="once-banner" onClick={onEdit}>
          <span className="once-badge">{tr('Solo oggi', 'Today only')}</span>
          <span className="once-list">{changes.map((c) => <span key={c.k}>{c.text}</span>)}</span>
        </button>
      )}
      {ss?.size > 1 && (
        <div className="ss-banner">
          <span className="ss-badge">
            <Link2 size={14} strokeWidth={2.4} aria-hidden /> {tr('Superset', 'Superset')} {ss.letter}
          </span>
          <div className="ss-seq">
            {ssNames.map((n, k) => (
              <button key={k} type="button" className={k === ss.pos ? 'on' : ''} aria-current={k === ss.pos ? 'step' : undefined} onClick={() => k !== ss.pos && onGoTo(ss.group[k])}>
                <b>{ss.letter}{k + 1}</b> {n}
              </button>
            ))}
          </div>
          <span className="muted small">
            {ss.pos < ss.size - 1
              ? tr('Fai una serie e passa subito a {0}{1}, senza recupero.', 'Do one set and move straight to {0}{1}, no rest.', [ss.letter, ss.pos + 2])
              : tr('Ultimo del giro: dopo la serie parte il recupero, poi torna a {0}1.', 'Last of the round: rest starts after the set, then go back to {0}1.', [ss.letter])}
          </span>
        </div>
      )}
      <div className="target">
        {bo ? (
          <>
            <span className="target-chip">
              <span className="grad-text">1×{ex.reps || '?'}</span>
              <span className="muted small">{tr('top set', 'top set')}</span>
            </span>
            <span className="target-chip">
              <span className="grad-text">{ex.setsLog.length - 1}×{backoffReps(ex) || '?'}</span>
              <span className="muted small">{tr('backoff −', 'backoff −')}{backoffPct(ex)}%</span>
            </span>
          </>
        ) : (
          <>
            <span className="target-chip">
              <span className="grad-text">{ex.setsLog.length}</span>
              <span className="muted small">{tr('serie', 'sets')}</span>
            </span>
            <span className="target-chip">
              <span className="grad-text">{ex.reps || '?'}</span>
              <span className="muted small">{tr('reps', 'reps')}</span>
            </span>
          </>
        )}
        {ex.rirTarget !== '' && ex.rirTarget != null && (
          <span className="target-chip">
            <span className="grad-text">{ex.rirTarget}</span>
            <span className="muted small">{tr('RIR', 'RIR')}</span>
          </span>
        )}
        {ex.setsLog.some((st) => st.drops?.length) && (
          <span className="target-chip">
            <TrendingDown size={16} strokeWidth={2.4} className="tech-ic" aria-hidden />
            <span className="grad-text">×{dropCount(ex)}</span>
            <span className="muted small">{tr('drop −', 'drop −')}{pct}%</span>
          </span>
        )}
        {Number(ex.rest) > 0 && (!ss || ss.size < 2 || ss.pos === ss.size - 1) && <span className="pill"><Timer size={13} strokeWidth={2.2} aria-hidden /> {mmss(Number(ex.rest))}</span>}
      </div>
      {ex.notes && <p className="notes"><StickyNote size={15} strokeWidth={2.2} aria-hidden /> {ex.notes}</p>}

      {last && (
        <div className="last-time">
          <div className="eyebrow last-head">
            <span>{tr('Ultima volta', 'Last time')}</span>
            <span>{formatDate(last.workout.startedAt)}</span>
          </div>
          <LastCapsules sets={last.exercise.setsLog} backoff={isBackoff(last.exercise)} />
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
            <div className="eyebrow">{tr('Carico consigliato oggi', 'Suggested load today')}</div>
            <b>{sugg.label}</b>
            <span className="small">{sugg.reason}</span>
          </div>
          {(bo ? ex.setsLog[0]?.weight === '' && !ex.setsLog[0]?.done : ex.setsLog.some((st) => st.weight === '' && !st.done)) && (
            <button
              className="btn small"
              onClick={() =>
                onChange({
                  ...ex,
                  setsLog: ex.setsLog.map((st, j) =>
                    st.weight === '' && !st.done && (!bo || j === 0) ? { ...st, weight: String(sugg.weight) } : st
                  ),
                })
              }
            >
              {tr('Applica', 'Apply')}
            </button>
          )}
        </div>
      )}

      {warmupSets(ex.setsLog.find((st) => st.weight !== '')?.weight || sugg?.weight).length > 0 && (
        <div className="warmup">
          <button className="warmup-toggle" onClick={() => setShowWarmup(!showWarmup)}>
            <span className="ic-label"><Flame size={16} strokeWidth={2.2} aria-hidden /> {tr('Riscaldamento', 'Warm-up')}</span>
            <span className="muted small">{showWarmup ? tr('Nascondi', 'Hide') : tr('3 serie di avvicinamento', '3 ramp-up sets')}</span>
          </button>
          {showWarmup && (
            <div className="warmup-list">
              {warmupSets(ex.setsLog.find((st) => st.weight !== '')?.weight || sugg?.weight).map((w, i) => (
                <div key={i} className="warmup-row">
                  <span className="muted">{w.pct}%</span>
                  <b>{kgLabel(w.weight)}</b>
                  <span>× {w.reps}</span>
                </div>
              ))}
              <span className="muted small">{tr('Recupero breve (60-90 s), senza affaticarti. Non contano come serie allenanti.', 'Short rest (60-90 s), without tiring yourself. They don\'t count as working sets.')}</span>
            </div>
          )}
        </div>
      )}

      <div className="sets">
        <div className="set-row head">
          <span>{tr('Serie', 'Set')}</span>
          <span>{tr('Peso', 'Weight')} ({wUnit()})</span>
          <span>{tr('Reps', 'Reps')}</span>
          <span></span>
        </div>
        {ex.setsLog.map((s, i) => (
          <div key={i} className="set-block">
          <div className={s.done ? 'set-row done' : 'set-row'}>
            <span className={`set-num ${bo ? (i === 0 ? 'top' : 'bo') : ''}`}>{bo ? (i === 0 ? tr('TOP', 'TOP') : `B${i}`) : i + 1}</span>
            <UnitInput
              step="0.5"
              value={s.weight}
              className={s.autoWeight && !s.done ? 'auto' : undefined}
              placeholder={suggestedWeight(i) || '–'}
              onValue={(v) => setWeight(i, v)}
            />
            <input
              type="number"
              inputMode="numeric"
              value={s.reps}
              placeholder={repsFor(i) || '–'}
              onChange={(e) => setField(i, { reps: e.target.value })}
            />
            <button className="check" onClick={() => toggleDone(i)} aria-label={tr("Serie fatta", 'Set done')}>
              {s.done ? <Check size={18} strokeWidth={3} aria-hidden /> : ''}
            </button>
            {s.done && (
              <div className="rir-row">
                <span className="rir-q">{tr('Reps in riserva', 'Reps in reserve')}</span>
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
          {s.drops?.map((d, k) => (
            <div key={k} className={`set-row drop-row ${d.done ? 'done' : ''}`}>
              <span className="drop-num" title={tr('Drop {0}', 'Drop {0}', [k + 1])}>
                <CornerDownRight size={13} strokeWidth={2.4} aria-hidden />
                <span>{tr('D', 'D')}{k + 1}</span>
              </span>
              <UnitInput
                step="0.5"
                value={d.weight}
                placeholder={dropSuggested(i, k) || '–'}
                onValue={(v) => setDrop(i, k, { weight: v })}
              />
              <input
                type="number"
                inputMode="numeric"
                value={d.reps}
                placeholder={tr('ced.', 'fail')}
                onChange={(e) => setDrop(i, k, { reps: e.target.value })}
              />
              <button className="check small-check" onClick={() => toggleDrop(i, k)} aria-label={tr('Drop {0} fatto', 'Drop {0} done', [k + 1])}>
                {d.done ? <Check size={16} strokeWidth={3} aria-hidden /> : ''}
              </button>
            </div>
          ))}
          </div>
        ))}
        <div className="row set-actions">
          <button className="auto-toggle" onClick={onToggleAuto} aria-pressed={autoRest}>
            <span className={`switch small-switch ${autoRest ? 'on' : ''}`}>
              <span />
            </span>
            <span className="small">{tr('Recupero automatico', 'Auto rest timer')}</span>
          </button>
          <button
            className="btn small"
            onClick={() => onChange({ ...ex, setsLog: addSet(ex) })}
          >
            {tr('+ Serie', '+ Set')}
          </button>
          {ex.setsLog.length > 1 && (
            <button className="btn small" onClick={() => onChange({ ...ex, setsLog: removeSet(ex) })}>
              {tr('− Serie', '− Set')}
            </button>
          )}
        </div>
      </div>

      <h3 className="fb-title">{tr('Com\'era il peso?', 'How was the weight?')}</h3>
      <FeedbackPicker
        options={WEIGHT_FEEDBACK}
        value={ex.weightFeedback}
        onChange={(v) => onChange({ ...ex, weightFeedback: v })}
        showHint
      />

      <h3 className="fb-title">{tr('Come è andato l\'esercizio?', 'How did the exercise go?')}</h3>
      <FeedbackPicker
        options={EXERCISE_FEEDBACK}
        value={ex.exerciseFeedback}
        onChange={(v) => onChange({ ...ex, exerciseFeedback: v })}
      />

      <textarea
        className="comment"
        rows={2}
        value={ex.comment}
        placeholder={tr("Commento (sensazioni, tecnica, cosa cambiare...)", 'Comment (feel, technique, what to change...)')}
        onChange={(e) => onChange({ ...ex, comment: e.target.value })}
      />
    </div>
  )
}

export default function Session({ data, setData, go }) {
  const w = data.active
  const scroller = useRef(null)
  const [page, setPage] = useState(0)
  const [editing, setEditing] = useState(null)
  const [adding, setAdding] = useState(null) // posizione dove inserire l'esercizio extra
  const rt = useRestTimer()
  const soundOn = restSoundOn(data)
  const timer = { ...rt, start: (sec) => rt.start(sec, soundOn) }
  const autoRest = data.settings?.autoRest !== false // attivo di default
  const total = w.exercises.length
  const ssInfo = supersetInfo(w.exercises)
  // Recupero da usare dopo l'esercizio i: in superset è quello dell'ultimo esercizio del giro
  const restAfter = (i) => {
    const g = ssInfo[i]?.group || [i]
    return Number(w.exercises[g[g.length - 1]]?.rest) || 0
  }
  const cur = Math.min(page, total - 1)

  // Testo della notifica di fine recupero: resta sul telefono, lo mostra il service worker
  const pushOn = restPushOn(data)
  useEffect(() => {
    if (!pushOn) return
    if (!timer.endsAt) {
      saveRestInfo({ cancelled: true })
      return
    }
    const g0 = (ssInfo[cur]?.group || [cur])[0]
    const order = [...w.exercises.keys()].filter((j) => j >= g0).concat([...w.exercises.keys()].filter((j) => j < g0))
    const j = order.find((k) => w.exercises[k].setsLog.some((x) => !x.done))
    const e = j != null ? w.exercises[j] : null
    const k = e ? e.setsLog.findIndex((x) => !x.done) : -1
    saveRestInfo({
      at: timer.endsAt,
      title: tr('Recupero finito', 'Rest is over'),
      body: e
        ? tr('Prossima: {0} · serie {1} di {2}', 'Next: {0} · set {1} of {2}', [exName(e.name), k + 1, e.setsLog.length])
        : tr('Serie finite: salva e termina l\'allenamento', 'All sets done: save and finish the workout'),
    })
  }, [pushOn, timer.endsAt, w.exercises, cur])
  const ssNext = page < total ? nextInSuperset(w.exercises, page) : null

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

  // Esercizio extra: va subito dopo l'esercizio (o il superset) che stai facendo, e ci porto lì
  const addAt = () => {
    if (page >= total) return total
    const g = ssInfo[page]?.group || [page]
    return g[g.length - 1] + 1
  }
  const insertExtra = (at, ex) => {
    setData((d) => {
      const list = d.active.exercises.slice()
      list.splice(at, 0, ex)
      return { ...d, active: { ...d.active, lastActivityAt: new Date().toISOString(), exercises: list } }
    })
    setAdding(null)
    requestAnimationFrame(() => requestAnimationFrame(() => goTo(at)))
  }
  const removeExercise = (i) => {
    setData((d) => {
      const list = d.active.exercises.slice()
      const [gone] = list.splice(i, 1)
      // se era il primo di un superset, quello dopo non può restare unito all'esercizio precedente
      if (!gone.superset && list[i]?.superset) list[i] = { ...list[i], superset: false }
      return { ...d, active: { ...d.active, lastActivityAt: new Date().toISOString(), exercises: list } }
    })
    setEditing(null)
  }

  const finish = () => {
    const finishedAt = new Date().toISOString()
    // dallo stato più recente, così l'ultima modifica (es. un peso appena scritto) non va persa
    setData((d) => (d.active ? { ...d, active: null, history: [{ ...d.active, finishedAt }, ...d.history] } : d))
    go('workout', { workoutId: w.id })
  }
  const discard = () => {
    if (!confirm(tr('Annullare questo allenamento? I dati inseriti andranno persi.', 'Cancel this workout? The data you entered will be lost.'))) return
    setData((d) => ({ ...d, active: null }))
    go('train')
  }

  const knownNames = useMemo(() => {
    const seen = new Set(EXERCISE_LIBRARY.map((n) => n.toLowerCase()))
    const extra = []
    for (const p of data.programs) for (const d of p.days) for (const e of d.exercises) if (e.name && !seen.has(e.name.toLowerCase())) { seen.add(e.name.toLowerCase()); extra.push(e.name) }
    return [...extra, ...EXERCISE_LIBRARY]
  }, [data.programs])

  const doneSets = w.exercises.reduce((n, e) => n + e.setsLog.filter((s) => s.done).length, 0)
  const allSets = w.exercises.reduce((n, e) => n + e.setsLog.length, 0)

  return (
    <div className="session">
      <header className="session-header">
        <button className="back" onClick={() => go('train')}>
          <ChevronLeft size={18} strokeWidth={2.2} aria-hidden /> {tr('Esci', 'Exit')}
        </button>
        <div className="session-title">
          <strong>{w.dayName}</strong>
          <span className="muted small">
            {w.programName}
            {w.mesoWeek ? tr(' · sett. {0}', ' · wk {0}', [w.mesoWeek]) : ''}
            {w.deload ? tr(' · scarico', ' · deload') : ''}
          </span>
        </div>
        <span className="progress-ring">
          {doneSets}/{allSets}
        </span>
      </header>

      <div className="dots">
        {groupsOfDots(ssInfo).map((g, gi) => {
          const dots = g.map((i) => {
            const e = w.exercises[i]
            const complete = e.setsLog.every((s) => s.done)
            return (
              <button
                key={i}
                className={`dot ${i === page ? 'current' : ''} ${complete ? 'complete' : ''}`}
                onClick={() => goTo(i)}
                aria-label={exName(e.name)}
              />
            )
          })
          return g.length > 1 ? (
            <span key={gi} className="dot-group">
              {dots}
            </span>
          ) : (
            dots
          )
        })}
        <button className={`dot end ${page === total ? 'current' : ''}`} onClick={() => goTo(total)} aria-label={tr("Fine", 'Finish')} />
        <button className="dot-add" onClick={() => setAdding(addAt())} aria-label={tr('Aggiungi esercizio', 'Add exercise')}>
          <Plus size={13} strokeWidth={2.6} aria-hidden />
        </button>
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
              onEdit={() => setEditing(i)}
              ss={ssInfo[i]}
              ssNames={(ssInfo[i]?.group || []).map((j) => exName(w.exercises[j].name))}
              onGoTo={goTo}
              onSetDone={() => {
                const info = ssInfo[i]
                // in superset: niente recupero tra gli esercizi, solo alla fine del giro
                if (info.size > 1 && info.pos < info.size - 1) return
                if (autoRest) timer.start(restAfter(i))
              }}
              autoRest={autoRest}
              onToggleAuto={() => setData((d) => ({ ...d, settings: { ...d.settings, autoRest: !autoRest } }))}
            />
          </section>
        ))}
        <section className="page">
          <div className="page-inner summary">
            <h2>{tr('Fine allenamento', 'Finish workout')}</h2>
            <p className="muted">
              {doneSets} {tr('serie su', 'sets out of')} {allSets} {tr('completate ·', 'completed ·')} {formatWorkoutDuration(w, new Date().toISOString(), true)}
            </p>
            <ul className="summary-list">
              {w.exercises.map((e, i) => {
                const fb = findFeedback(EXERCISE_FEEDBACK, e.exerciseFeedback)
                return (
                  <li key={i} onClick={() => goTo(i)}>
                    <span>
                      {exName(e.name)}
                      {e.original && <span className="once-badge mini">{tr('Solo oggi', 'Today only')}</span>}
                      {e.extra && <span className="once-badge mini extra-badge">{tr('Extra', 'Extra')}</span>}
                    </span>
                    <span className="muted">
                      {e.setsLog.filter((s) => s.done).length}/{e.setsLog.length} {fb && <FbIcon id={fb.id} size={14} />}
                    </span>
                  </li>
                )
              })}
            </ul>
            <button className="btn wide add-extra" onClick={() => setAdding(total)}>
              <Plus size={17} strokeWidth={2.4} aria-hidden /> {tr('Aggiungi esercizio', 'Add exercise')}
            </button>
            <button className="btn primary wide" onClick={finish}>
              {tr('Salva e termina', 'Save and finish')}
            </button>
            <button className="btn danger-text wide" onClick={discard}>
              {tr('Annulla allenamento', 'Cancel workout')}
            </button>
          </div>
        </section>
      </div>

      {editing != null && w.exercises[editing] && (
        <SessionEditSheet
          ex={w.exercises[editing]}
          canSuperset={editing > 0}
          knownNames={knownNames}
          onSave={(next) => {
            updateExercise(editing, next)
            setEditing(null)
          }}
          onClose={() => setEditing(null)}
          onRemove={w.exercises[editing].extra ? () => removeExercise(editing) : undefined}
        />
      )}

      {adding != null && (
        <SessionEditSheet
          adding
          ex={newExtraExercise({ name: '', sets: 3, reps: '10', rest: 90 })}
          canSuperset={adding > 0}
          knownNames={knownNames}
          onSave={(next) => insertExtra(adding, next)}
          onClose={() => setAdding(null)}
        />
      )}

      <footer className="session-footer">
        {timer.running ? (
          <div className="timer">
            <span className="timer-fill" style={{ width: `${(timer.left / (timer.total || 1)) * 100}%` }} />
            <span>{tr('Recupero', 'Rest')}</span>
            <strong>{mmss(timer.left)}</strong>
            <button className="btn small" onClick={() => timer.add(-15)}>
              −15
            </button>
            <button className="btn small" onClick={() => timer.add(15)}>
              +15
            </button>
            <button className="btn small" onClick={timer.stop}>
              {tr('Salta', 'Skip')}
            </button>
          </div>
        ) : (
          <div className="nav-buttons">
            <button className="btn nav-sq" disabled={page === 0} onClick={() => goTo(page - 1)} aria-label={tr("Precedente", 'Previous')}>
              <ChevronLeft size={22} strokeWidth={2.2} aria-hidden />
            </button>
            <button
              className="btn timer-start"
              onClick={() => timer.start(restAfter(cur) || 90)}
            >
              <Timer size={17} strokeWidth={2.2} aria-hidden /> {tr('Recupero', 'Rest')} {mmss(restAfter(cur) || 90)}
            </button>
            {ssNext != null ? (
              <button className="btn primary" onClick={() => goTo(ssNext)}>
                {ssInfo[ssNext].letter}
                {ssInfo[ssNext].pos + 1} <ChevronRight size={18} strokeWidth={2.2} aria-hidden />
              </button>
            ) : (
              <button className="btn primary" disabled={page === total} onClick={() => goTo(page + 1)}>
                {page === total - 1 ? tr('Fine', 'Finish') : tr('Avanti', 'Next')} <ChevronRight size={18} strokeWidth={2.2} aria-hidden />
              </button>
            )}
          </div>
        )}
      </footer>
    </div>
  )
}
