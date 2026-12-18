import { tr } from '../i18n.js'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronRight, GripVertical, Layers, Link2, Pencil, Share, Timer, TrendingDown, Unlink2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { uid, mesoWeek } from '../store.js'
import { EXERCISE_LIBRARY, MUSCLES, musclesOf, exName, canonName } from '../exercises.js'
import Analysis from './Analysis.jsx'
import ShareSheet from './ShareSheet.jsx'
import { SubHeader } from '../components.jsx'
import { ConfirmSheet, SwipeRow } from '../swipe.jsx'
import { DROP_PCT_OPTIONS, DEFAULT_DROP_PCT, BACKOFF_PCT_OPTIONS, DEFAULT_BACKOFF_PCT, dropCount, dropStart, isBackoff, supersetInfo } from '../techniques.js'

// Lunghezza massima del nome di un giorno (es. "Push - Petto e spalle")
const DAY_NAME_MAX = 30
const PROGRAM_NAME_MAX = 40

const move = (arr, i, dir) => {
  const j = i + dir
  if (j < 0 || j >= arr.length) return arr
  const copy = [...arr]
  ;[copy[i], copy[j]] = [copy[j], copy[i]]
  return copy
}
// Sposta un esercizio lasciando le superserie al loro posto (il legame "superserie" resta alla posizione)
const moveExerciseIn = (list, i, dir) => {
  const moved = move(list, i, dir)
  return moved.map((e, k) => ({ ...e, superset: k > 0 && !!list[k].superset }))
}

// Trascinamento: l'esercizio porta con sé solo se stesso. Se era il primo di una superserie, il successivo
// diventa il nuovo primo; se lo lasci dentro una superserie (tra due esercizi collegati) entra nel gruppo.
const reorderExercises = (list, from, to) => {
  if (from === to) return list
  const items = list.map((e) => ({ ...e }))
  const [it] = items.splice(from, 1)
  if (!it.superset && items[from]?.superset) items[from].superset = false
  items.splice(to, 0, it)
  it.superset = to > 0 && !!items[to + 1]?.superset
  if (items[0]) items[0].superset = false
  return items
}

const LONG_PRESS_MS = 300
const MOVE_TOLERANCE = 8
const SLOT_GAP = 12

// Riordino a trascinamento: tieni premuto un box, poi spostalo. Funziona con dito e mouse.
function useDragReorder(onDrop) {
  const st = useRef(null)
  const onDropRef = useRef(onDrop)
  onDropRef.current = onDrop
  const suppressClick = useRef(false)
  const [view, setView] = useState(null) // { from, to, dy, slot }

  useEffect(() => {
    // Con il trascinamento attivo blocca lo scroll della pagina su iPhone (serve un listener non passivo)
    const block = (e) => {
      if (st.current?.active && e.cancelable) e.preventDefault()
    }
    window.addEventListener('touchmove', block, { passive: false })
    return () => window.removeEventListener('touchmove', block)
  }, [])

  const compute = () => {
    const s = st.current
    const dy = s.clientY + window.scrollY - (s.startY + s.startScroll)
    const r = s.rects[s.from]
    const center = r.top + r.height / 2 + dy
    let to = 0
    s.rects.forEach((o, j) => {
      if (j !== s.from && o.top + o.height / 2 < center) to++
    })
    s.to = to
    setView({ from: s.from, to, dy, slot: r.height + SLOT_GAP })
  }

  const autoScroll = () => {
    const s = st.current
    if (!s?.active) return
    const edge = 90
    const bottom = window.innerHeight - 110 // sopra la barra in basso
    let v = 0
    if (s.clientY < edge) v = -Math.ceil((edge - s.clientY) / 6)
    else if (s.clientY > bottom) v = Math.ceil((s.clientY - bottom) / 6)
    if (v) {
      window.scrollBy(0, v)
      compute()
    }
    s.raf = requestAnimationFrame(autoScroll)
  }

  const end = (commit) => {
    const s = st.current
    if (!s) return
    clearTimeout(s.timer)
    cancelAnimationFrame(s.raf)
    window.removeEventListener('pointermove', s.onMove)
    window.removeEventListener('pointerup', s.onUp)
    window.removeEventListener('pointercancel', s.onCancel)
    if (s.active) {
      suppressClick.current = true
      setTimeout(() => (suppressClick.current = false), 350)
      if (commit && s.to !== s.from) onDropRef.current(s.from, s.to)
    }
    st.current = null
    setView(null)
  }

  const start = (i) => (e) => {
    if (e.button !== undefined && e.button !== 0) return
    if (st.current) end(false)
    const s = {
      from: i,
      to: i,
      startX: e.clientX,
      startY: e.clientY,
      clientY: e.clientY,
      startScroll: window.scrollY,
      active: false,
    }
    s.onMove = (ev) => {
      s.clientY = ev.clientY
      if (!s.active) {
        // è uno scroll o uno swipe per eliminare
        if (Math.abs(ev.clientY - s.startY) > MOVE_TOLERANCE || Math.abs(ev.clientX - s.startX) > MOVE_TOLERANCE) end(false)
        return
      }
      compute()
    }
    s.onUp = () => end(true)
    s.onCancel = () => end(false)
    s.timer = setTimeout(() => {
      const nodes = [...document.querySelectorAll('[data-ex-idx]')]
      s.rects = nodes.map((n) => {
        const r = n.getBoundingClientRect()
        return { top: r.top + window.scrollY, height: r.height }
      })
      if (!s.rects[i]) return end(false)
      s.active = true
      navigator.vibrate?.(15)
      compute()
      s.raf = requestAnimationFrame(autoScroll)
    }, LONG_PRESS_MS)
    st.current = s
    window.addEventListener('pointermove', s.onMove)
    window.addEventListener('pointerup', s.onUp)
    window.addEventListener('pointercancel', s.onCancel)
  }

  const styleFor = (i) => {
    if (!view) return undefined
    if (i === view.from) return { transform: `translateY(${view.dy}px) scale(1.02)` }
    if (view.from < view.to && i > view.from && i <= view.to) return { transform: `translateY(${-view.slot}px)` }
    if (view.to < view.from && i >= view.to && i < view.from) return { transform: `translateY(${view.slot}px)` }
    return { transform: 'translateY(0)' }
  }

  return { start, view, styleFor, suppressClick }
}

export const norm = (t) =>
  (t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()

export const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
export const REPS_QUICK = ['5', '6', '8', '10', '12', '15', '8-10', '10-12', 'max']
export const REST_QUICK = [45, 60, 90, 120, 180]
export const RIR_QUICK = ['', '0', '1', '2', '3']

export function Stepper({ value, onChange, min = 0, step = 1, format = (v) => v }) {
  return (
    <div className="stepper">
      <button className="step-btn" onClick={() => onChange(Math.max(min, value - step))} aria-label={tr("Meno", 'Less')}>
        −
      </button>
      <span className="val">{format(value)}</span>
      <button className="step-btn" onClick={() => onChange(value + step)} aria-label={tr("Più", 'More')}>
        +
      </button>
    </div>
  )
}

// Scelta della tecnica (normali / backoff / drop set): usata nell'editor del programma e in "Modifica solo per oggi"
export function TechniqueBox({ ex, set }) {
  return (
    <div className="stepper-box">
      <span className="label">{tr('Tecnica', 'Technique')}</span>
      <div className="segmented">
        <button className={!dropCount(ex) && !isBackoff(ex) ? 'on' : ''} onClick={() => set({ drops: 0, backoff: false })}>
          {tr('Normali', 'Straight')}
        </button>
        <button
          className={isBackoff(ex) ? 'on' : ''}
          onClick={() => set({ drops: 0, backoff: true, backoffPct: ex.backoffPct || DEFAULT_BACKOFF_PCT, backoffReps: ex.backoffReps ?? '', sets: Math.max(2, Number(ex.sets) || 0) })}
        >
          {tr('Backoff', 'Backoff')}
        </button>
        <button
          className={dropCount(ex) ? 'on' : ''}
          onClick={() => set({ backoff: false, drops: dropCount(ex) || 2, dropOn: ex.dropOn || 'last', dropPct: ex.dropPct || DEFAULT_DROP_PCT })}
        >
          {tr('Drop set', 'Drop set')}
        </button>
      </div>
      {isBackoff(ex) && (
        <div className="drop-config">
          <div className="row spread">
            <span>{tr('Peso backoff rispetto al top set', 'Backoff weight vs top set')}</span>
          </div>
          <div className="quick">
            {BACKOFF_PCT_OPTIONS.map((p) => (
              <button key={p} className={(Number(ex.backoffPct) || DEFAULT_BACKOFF_PCT) === p ? 'on' : ''} onClick={() => set({ backoffPct: p })}>
                −{p}%
              </button>
            ))}
          </div>
          <div className="row spread">
            <span>{tr('Reps backoff', 'Backoff reps')}</span>
            <div className="stepper">
              <input className="val" value={ex.backoffReps ?? ''} onChange={(e) => set({ backoffReps: e.target.value })} placeholder={String(ex.reps || '')} />
            </div>
          </div>
          <span className="muted small">
            {tr('Serie 1 = top set (', 'Set 1 = top set (')}{ex.reps} {tr('reps, la più pesante). Poi', 'reps, the heaviest). Then')} {Math.max(0, (Number(ex.sets) || 1) - 1)} {tr('backoff con −', 'backoff at −')}{Number(ex.backoffPct) || DEFAULT_BACKOFF_PCT}{tr('% di peso', '% weight')}
            {String(ex.backoffReps ?? '').trim() ? tr(' per {0} reps', ' for {0} reps', [ex.backoffReps]) : ''}.
          </span>
        </div>
      )}
      {dropCount(ex) > 0 && (
        <div className="drop-config">
          <div className="row spread">
            <span>{tr('Riduzioni di peso', 'Weight drops')}</span>
            <Stepper value={dropCount(ex)} min={1} onChange={(v) => set({ drops: Math.min(5, v) })} />
          </div>
          <div className="row spread">
            <span>{tr('Riduzione per drop', 'Drop per step')}</span>
          </div>
          <div className="quick">
            {DROP_PCT_OPTIONS.map((p) => (
              <button key={p} className={(Number(ex.dropPct) || DEFAULT_DROP_PCT) === p ? 'on' : ''} onClick={() => set({ dropPct: p })}>
                −{p}%
              </button>
            ))}
          </div>
          <div className="segmented small-seg">
            <button className={(ex.dropOn || 'last') === 'last' ? 'on' : ''} onClick={() => set({ dropOn: 'last' })}>
              {tr('Solo ultima', 'Last only')}
            </button>
            <button
              className={ex.dropOn === 'from' ? 'on' : ''}
              onClick={() => set({ dropOn: 'from', dropFrom: Math.min(Number(ex.dropFrom) || 2, Math.max(1, Number(ex.sets) || 1)) })}
            >
              {tr('Dalla serie…', 'From set…')}
            </button>
            <button className={ex.dropOn === 'all' ? 'on' : ''} onClick={() => set({ dropOn: 'all' })}>
              {tr('Tutte', 'All')}
            </button>
          </div>
          {ex.dropOn === 'from' && (
            <div className="row spread">
              <span>{tr('Drop dalla serie', 'Drops from set')}</span>
              <Stepper
                value={Math.min(Number(ex.dropFrom) || 2, Number(ex.sets) || 1)}
                min={1}
                onChange={(v) => set({ dropFrom: Math.min(v, Number(ex.sets) || 1) })}
              />
            </div>
          )}
          <div className="drop-preview">
            {Array.from({ length: Number(ex.sets) || 1 }, (_, i) => (
              <span key={i} className={i >= dropStart(ex, Number(ex.sets) || 1) ? 'on' : ''}>
                {i + 1}
              </span>
            ))}
            <span className="muted small">{tr('serie con drop', 'sets with drops')}</span>
          </div>
          <span className="muted small">
            {tr('La serie è a cedimento, poi scarichi il', 'The set goes to failure, then you strip')} {Number(ex.dropPct) || DEFAULT_DROP_PCT}{tr('% e continui fino a cedimento, per', '% and continue to failure, for')}{' '}
            {dropCount(ex)} {dropCount(ex) === 1 ? tr('volta', 'time') : tr('volte', 'times')}{tr(', senza recupero. Ogni drop conta mezza serie nell\'Analisi.', ', with no rest. Each drop counts as half a set in Analysis.')}
          </span>
        </div>
      )}
    </div>
  )
}

function ExerciseSheet({ initial, isNew, canSuperset, knownNames, onSave, onDelete, onMove, onClose }) {
  const [ex, setEx] = useState(() => ({ ...initial, name: exName(initial.name) }))
  const set = (patch) => setEx((e) => ({ ...e, ...patch }))

  const suggestions = useMemo(() => {
    const q = norm(ex.name)
    if (!q) return []
    // ogni parola scritta deve essere l'inizio di una parola del nome, in qualunque ordine ("cavi croci" trova "Croci ai cavi"); prima chi inizia così
    const words = q.split(' ')
    return knownNames
      .map((n) => ({ n, k: norm(n) }))
      .filter(({ k }) => k !== q && words.every((w) => (' ' + k).includes(' ' + w)))
      .sort((a, b) => (b.k.startsWith(q) - a.k.startsWith(q)) || a.k.length - b.k.length)
      .slice(0, 12)
      .map(({ n }) => n)
  }, [ex.name, knownNames])

  const muscles = musclesOf(ex)
  const cycleMuscle = (id) => {
    const primary = muscles.primary.filter((m) => m !== id)
    const secondary = muscles.secondary.filter((m) => m !== id)
    if (muscles.primary.includes(id)) secondary.push(id)
    else if (!muscles.secondary.includes(id)) primary.push(id)
    set({ muscles: { primary, secondary } })
  }

  const save = () => onSave({ ...ex, name: canonName(ex.name) || tr('Esercizio', 'Exercise') })

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        <div className="sheet-head">
          <h2>{isNew ? tr('Nuovo esercizio', 'New exercise') : tr('Modifica esercizio', 'Edit exercise')}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={tr("Chiudi", 'Close')}>
            <X size={20} strokeWidth={2.2} aria-hidden />
          </button>
        </div>

        <label className="field">
          <span>{tr('Nome', 'Name')}</span>
          <input
            value={ex.name}
            autoFocus={isNew}
            placeholder={tr("es. Panca piana", 'e.g. Bench press')}
            onChange={(e) => set({ name: e.target.value })}
          />
        </label>
        {suggestions.length > 0 && (
          <div className="suggestions">
            {suggestions.map((n) => (
              <button key={n} className="suggestion" onClick={() => set({ name: n })}>
                {n}
              </button>
            ))}
          </div>
        )}

        <div className="stepper-grid">
          <div className="stepper-box">
            <span className="label">{tr('Serie', 'Sets')}</span>
            <Stepper value={Number(ex.sets) || 1} min={1} onChange={(v) => set({ sets: v })} />
          </div>
          <div className="stepper-box">
            <span className="label">{tr('Reps', 'Reps')}</span>
            <div className="stepper">
              <input
                className="val"
                value={ex.reps}
                onChange={(e) => set({ reps: e.target.value })}
                placeholder="8"
              />
            </div>
          </div>
        </div>
        <div className="quick">
          {REPS_QUICK.map((r) => (
            <button key={r} className={String(ex.reps) === r ? 'on' : ''} onClick={() => set({ reps: r })}>
              {r}
            </button>
          ))}
        </div>

        <div className="stepper-box">
          <span className="label">{tr('Recupero', 'Rest')}</span>
          <Stepper value={Number(ex.rest) || 0} step={15} onChange={(v) => set({ rest: v })} format={mmss} />
          <div className="quick">
            {REST_QUICK.map((r) => (
              <button key={r} className={Number(ex.rest) === r ? 'on' : ''} onClick={() => set({ rest: r })}>
                {mmss(r)}
              </button>
            ))}
          </div>
        </div>

        <div className="stepper-box">
          <span className="label">{tr('RIR target', 'Target RIR')}</span>
          <div className="quick">
            {RIR_QUICK.map((r) => (
              <button key={r} className={String(ex.rir ?? '') === r ? 'on' : ''} onClick={() => set({ rir: r })}>
                {r === '' ? tr('Nessuno', 'None') : r === '3' ? '3+' : r}
              </button>
            ))}
          </div>
        </div>

        <TechniqueBox ex={ex} set={set} />

        {canSuperset && (
          <div className="row spread superset-toggle">
            <span className="ic-label">
              <Link2 size={17} strokeWidth={2.2} aria-hidden /> {tr('In superserie con l\'esercizio precedente', 'In superset with the previous exercise')}
            </span>
            <button className={`switch ${ex.superset ? 'on' : ''}`} onClick={() => set({ superset: !ex.superset })} aria-label={tr("Superserie", 'Superset')}>
              <span />
            </button>
          </div>
        )}
        {canSuperset && ex.superset && (
          <span className="muted small">{tr('Nessun recupero tra gli esercizi della superserie: il recupero parte dopo l\'ultimo esercizio del giro.', 'No rest between the exercises of the superset: rest starts after the last exercise of the round.')}</span>
        )}

        <div className="field">
          <span>{tr('Muscoli · tocca: primario → secondario → nessuno', 'Muscles · tap: primary → secondary → none')}</span>
          <div className="muscle-chips">
            {MUSCLES.map((m) => {
              const role = muscles.primary.includes(m.id) ? 'primary' : muscles.secondary.includes(m.id) ? 'secondary' : ''
              return (
                <button key={m.id} className={`mchip ${role}`} onClick={() => cycleMuscle(m.id)}>
                  {m.label}
                </button>
              )
            })}
          </div>
        </div>

        <label className="field">
          <span>{tr('Note', 'Notes')}</span>
          <textarea
            rows={2}
            value={ex.notes}
            placeholder={tr("Tecnica, tempo, RPE, varianti...", 'Technique, tempo, RPE, variations...')}
            onChange={(e) => set({ notes: e.target.value })}
          />
        </label>

        {!isNew && (
          <div className="row">
            <button className="btn small" onClick={() => onMove(-1)}>
              <ArrowUp size={16} strokeWidth={2.2} aria-hidden /> {tr('Sposta su', 'Move up')}
            </button>
            <button className="btn small" onClick={() => onMove(1)}>
              <ArrowDown size={16} strokeWidth={2.2} aria-hidden /> {tr('Sposta giù', 'Move down')}
            </button>
          </div>
        )}

        <div className="sheet-actions">
          {!isNew && (
            <button className="btn danger-text" onClick={onDelete}>
              {tr('Elimina', 'Delete')}
            </button>
          )}
          <button className="btn primary" onClick={save}>
            {isNew ? tr('Aggiungi', 'Add') : tr('Salva', 'Save')}
          </button>
        </div>
      </div>
    </div>
  )
}

function MesoCard({ program, update }) {
  const m = program.meso
  const mw = mesoWeek(program)
  const set = (patch) => update((p) => ({ ...p, meso: { ...p.meso, ...patch } }))
  const thisMonday = () => {
    const d = new Date()
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
    return d.toISOString().slice(0, 12)
  }
  if (!m) {
    return (
      <div className="card meso-card">
        <strong>{tr('Mesociclo', 'Mesocycle')}</strong>
        <span className="muted small">
          {tr('Organizza il programma in blocchi di settimane con una settimana di scarico (deload) alla fine.', 'Organise the program in blocks of weeks with a deload week at the end.')}
        </span>
        <button className="btn" onClick={() => update((p) => ({ ...p, meso: { weeks: 5, deload: true, start: thisMonday() } }))}>
          {tr('Attiva mesociclo', 'Enable mesocycle')}
        </button>
      </div>
    )
  }
  return (
    <div className="card meso-card">
      <div className="row spread">
        <strong>{tr('Mesociclo', 'Mesocycle')}</strong>
        {mw && <span className="pill">{mw.deload ? tr('Scarico', 'Deload') : tr('Sett. {0}/{1}', 'Wk {0}/{1}', [mw.week, mw.weeks])}</span>}
      </div>
      <div className="row spread">
        <span>{tr('Durata', 'Length')}</span>
        <div className="stepper">
          <button className="step-btn" onClick={() => set({ weeks: Math.max(2, m.weeks - 1) })}>
            −
          </button>
          <span className="val small-val">{m.weeks}</span>
          <button className="step-btn" onClick={() => set({ weeks: Math.min(12, m.weeks + 1) })}>
            +
          </button>
        </div>
      </div>
      <div className="row spread">
        <span>{tr('Ultima settimana di scarico', 'Last week is a deload')}</span>
        <button className={`switch ${m.deload ? 'on' : ''}`} onClick={() => set({ deload: !m.deload })} aria-label={tr("Deload", 'Deload')}>
          <span />
        </button>
      </div>
      <label className="field">
        <span>{tr('Inizio settimana 1', 'Week 1 start')}</span>
        <input type="date" value={m.start || ''} onChange={(e) => set({ start: e.target.value })} />
      </label>
      <span className="muted small">
        {tr('Nella settimana di scarico l\'allenamento parte con metà serie, RIR target 3 e carico consigliato −10%.', 'In the deload week the workout starts with half the sets, target RIR 3 and suggested load −10%.')}
      </span>
      <div className="row">
        <button className="btn small" onClick={() => set({ start: thisMonday() })}>
          {tr('Ricomincia da questa settimana', 'Restart from this week')}
        </button>
        <button className="btn small danger-text" onClick={() => update((p) => ({ ...p, meso: null }))}>
          {tr('Disattiva', 'Turn off')}
        </button>
      </div>
    </div>
  )
}

export default function ProgramEditor({ data, setData, go, programId }) {
  const program = data.programs.find((p) => p.id === programId)
  const [dayId, setDayId] = useState(program?.days[0]?.id ?? null)
  // editing: { exercise, isNew } oppure null
  const [editing, setEditing] = useState(null)
  const [tab, setTab] = useState('scheda')
  const [sharing, setSharing] = useState(false)
  const [asking, setAsking] = useState(null) // richiesta di conferma eliminazione

  const knownNames = useMemo(() => {
    const used = data.programs.flatMap((p) => p.days.flatMap((d) => d.exercises.map((e) => e.name)))
    return [...new Set([...used.filter(Boolean), ...EXERCISE_LIBRARY].map(exName))]
  }, [data.programs])

  const dropRef = useRef(null)
  const drag = useDragReorder((from, to) => dropRef.current?.(from, to))

  if (!program) {
    return (
      <div className="empty">
        <p>{tr('Programma non trovato.', 'Program not found.')}</p>
        <button className="btn" onClick={() => go('programs')}>
          {tr('Torna ai programmi', 'Back to programs')}
        </button>
      </div>
    )
  }

  const day = program.days.find((d) => d.id === dayId) || program.days[0]
  const dayIndex = program.days.indexOf(day)

  const update = (fn) =>
    setData((d) => ({ ...d, programs: d.programs.map((p) => (p.id === programId ? fn(p) : p)) }))
  const updateDay = (id, fn) => update((p) => ({ ...p, days: p.days.map((d) => (d.id === id ? fn(d) : d)) }))

  const addDay = () => {
    const letter = String.fromCharCode(65 + program.days.length)
    const nd = { id: uid(), name: tr('Giorno {0}', 'Day {0}', [letter]), exercises: [] }
    update((p) => ({ ...p, days: [...p.days, nd] }))
    setDayId(nd.id)
  }
  const duplicateDay = () => {
    const nd = { ...day, id: uid(), name: tr('{0} (copia)', '{0} (copy)', [day.name]), exercises: day.exercises.map((e) => ({ ...e, id: uid() })) }
    update((p) => ({ ...p, days: [...p.days.slice(0, dayIndex + 1), nd, ...p.days.slice(dayIndex + 1)] }))
    setDayId(nd.id)
  }
  const removeDay = () => {
    const next = program.days[dayIndex + 1] || program.days[dayIndex - 1]
    update((p) => ({ ...p, days: p.days.filter((d) => d.id !== day.id) }))
    setDayId(next?.id ?? null)
  }

  const saveExercise = (ex) => {
    updateDay(day.id, (d) => ({
      ...d,
      exercises: d.exercises.some((e) => e.id === ex.id)
        ? d.exercises.map((e) => (e.id === ex.id ? ex : e))
        : [...d.exercises, ex],
    }))
    setEditing(null)
  }
  const deleteExercise = (id) => {
    updateDay(day.id, (d) => {
      const i = d.exercises.findIndex((e) => e.id === id)
      const removed = d.exercises[i]
      const list = d.exercises.filter((e) => e.id !== id)
      // se tolgo il primo di una superserie, il successivo diventa il nuovo primo
      if (removed && !removed.superset && list[i]?.superset) list[i] = { ...list[i], superset: false }
      return { ...d, exercises: list }
    })
    setEditing(null)
  }
  const moveExercise = (id, dir) =>
    updateDay(day.id, (d) => ({ ...d, exercises: moveExerciseIn(d.exercises, d.exercises.findIndex((e) => e.id === id), dir) }))

  dropRef.current = (from, to) => updateDay(day.id, (d) => ({ ...d, exercises: reorderExercises(d.exercises, from, to) }))

  const removeProgram = () => {
    setData((d) => ({ ...d, programs: d.programs.filter((p) => p.id !== programId) }))
    go('programs')
  }

  const totalSets = day ? day.exercises.reduce((n, e) => n + (Number(e.sets) || 0), 0) : 0
  const ssInfo = day ? supersetInfo(day.exercises) : []
  const toggleLink = (i) =>
    updateDay(day.id, (d) => ({ ...d, exercises: d.exercises.map((e, k) => (k === i ? { ...e, superset: !e.superset } : e)) }))

  return (
    <>
      <SubHeader
        title={tr("Programma", 'Program')}
        onBack={() => go('programs')}
        right={
          <button className="sq-btn" onClick={() => setSharing(true)} aria-label={tr("Condividi", 'Share')}>
            <Share size={18} strokeWidth={2.2} aria-hidden />
          </button>
        }
      />
      {sharing && <ShareSheet program={program} onClose={() => setSharing(false)} />}

      <label className="day-name-field">
        <input
          className="title-input"
          value={program.name}
          maxLength={PROGRAM_NAME_MAX}
          aria-label={tr("Nome del programma", 'Program name')}
          onChange={(e) => update((p) => ({ ...p, name: e.target.value }))}
          onBlur={(e) => {
            const clean = e.target.value.trim().replace(/\s+/g, ' ')
            if (clean !== program.name) update((p) => ({ ...p, name: clean }))
          }}
          placeholder={tr("Nome del programma", 'Program name')}
        />
        <Pencil className="day-name-pencil" size={18} strokeWidth={2} aria-hidden />
      </label>

      <div className="segmented">
        <button className={tab === 'scheda' ? 'on' : ''} onClick={() => setTab('scheda')}>
          {tr('Scheda', 'Plan')}
        </button>
        <button className={tab === 'analisi' ? 'on' : ''} onClick={() => setTab('analisi')}>
          {tr('Analisi', 'Analysis')}
        </button>
      </div>

      {tab === 'analisi' ? (
        <Analysis
          program={program}
          history={data.history}
          update={update}
          bodyWeight={(() => {
            const m = [...(data.measurements || [])].sort((a, b) => (a.date < b.date ? 1 : -1)).find((x) => Number(x.weight) > 0)
            return m ? Number(m.weight) : null
          })()}
        />
      ) : (
      <>
      <div className="day-tabs">
        {program.days.map((d) => (
          <button key={d.id} className={d.id === day?.id ? 'day-tab active' : 'day-tab'} onClick={() => setDayId(d.id)}>
            <span className="day-tab-name">{d.name || tr('Senza nome', 'Untitled')}</span>
            <span className="count">{d.exercises.length}</span>
          </button>
        ))}
        <button className="day-tab add" onClick={addDay}>
          {tr('+ Giorno', '+ Day')}
        </button>
      </div>

      {day ? (
        <div className="day-panel">
          <div className="day-name-row">
            <label className="day-name-field grow">
              <input
                className="day-name-input"
                value={day.name}
                maxLength={DAY_NAME_MAX}
                placeholder={tr("Nome del giorno", 'Day name')}
                aria-label={tr("Nome del giorno", 'Day name')}
                onChange={(e) => updateDay(day.id, (d) => ({ ...d, name: e.target.value }))}
                onBlur={(e) => {
                  const clean = e.target.value.trim().replace(/\s+/g, ' ')
                  if (clean !== day.name) updateDay(day.id, (d) => ({ ...d, name: clean }))
                }}
              />
              <Pencil className="day-name-pencil" size={16} strokeWidth={2} aria-hidden />
            </label>
            <span className="muted small">
              {day.exercises.length} {tr('esercizi ·', 'exercises ·')} {totalSets} {tr('serie', 'sets')}
            </span>
          </div>

          {day.exercises.length === 0 && (
            <div className="empty-day">{tr('Nessun esercizio. Aggiungi il primo qui sotto.', 'No exercises. Add the first one below.')}</div>
          )}

          {day.exercises.map((ex, i) => {
            const ss = ssInfo[i]
            const inGroup = ss.size > 1
            return (
              <div
                key={ex.id}
                data-ex-idx={i}
                style={drag.styleFor(i)}
                className={`ex-item ${inGroup ? 'in-ss' : ''} ${inGroup && ss.pos === 0 ? 'ss-first' : ''} ${inGroup && ss.pos === ss.size - 1 ? 'ss-last' : ''} ${drag.view ? 'drag-on' : ''} ${drag.view?.from === i ? 'dragging' : ''}`}
              >
                {i > 0 && (
                  <button
                    className={`link-toggle ${ex.superset ? 'on' : ''}`}
                    onClick={() => toggleLink(i)}
                    aria-label={ex.superset ? tr('Separa dalla superserie', 'Split from the superset') : tr('Unisci in superserie', 'Join in superset')}
                  >
                    {ex.superset ? <Link2 size={14} strokeWidth={2.4} aria-hidden /> : <Unlink2 size={14} strokeWidth={2.2} aria-hidden />}
                    <span>{ex.superset ? tr('Superserie', 'Superset') : tr('Unisci in superserie', 'Join in superset')}</span>
                  </button>
                )}
                {inGroup && ss.pos === 0 && <div className="ss-label">{tr('Superserie', 'Superset')} {ss.letter} {tr('· senza recupero tra gli esercizi', '· no rest between exercises')}</div>}
                <SwipeRow
                  disabled={!!drag.view}
                  onDelete={() =>
                    setAsking({
                      title: tr('Eliminare "{0}"?', 'Delete "{0}"?', [exName(ex.name) || tr('Esercizio', 'Exercise')]),
                      message: tr('Lo togli da {0}. Lo storico degli allenamenti resta.', 'You remove it from {0}. The workout history stays.', [day.name || 'questo giorno']),
                      run: () => deleteExercise(ex.id),
                    })
                  }
                >
                <button
                  className="ex-row"
                  onPointerDown={drag.start(i)}
                  onContextMenu={(e) => e.preventDefault()}
                  onClick={() => {
                    if (drag.suppressClick.current) return
                    setEditing({ exercise: ex, isNew: false })
                  }}
                >
                  <span className="num">{inGroup ? `${ss.letter}${ss.pos + 1}` : i + 1}</span>
                  <div className="info">
                    <span className="name ellipsis">{exName(ex.name) || tr('Esercizio', 'Exercise')}</span>
                    <div className="meta">
                      {isBackoff(ex) ? (
                        <span>
                          <b>1</b> × <b>{ex.reps}</b> + <b>{Math.max(0, (Number(ex.sets) || 1) - 1)}</b> × <b>{String(ex.backoffReps ?? '').trim() || ex.reps}</b>
                        </span>
                      ) : (
                        <span>
                          <b>{ex.sets}</b> × <b>{ex.reps}</b>
                        </span>
                      )}
                      {Number(ex.rest) > 0 && (!inGroup || ss.pos === ss.size - 1) && (
                        <span><Timer size={13} strokeWidth={2.2} aria-hidden /> {mmss(Number(ex.rest))}</span>
                      )}
                      {ex.rir !== undefined && ex.rir !== '' && <span>{tr('RIR', 'RIR')} {ex.rir}</span>}
                      {isBackoff(ex) && (
                        <span className="tech-tag">
                          <Layers size={13} strokeWidth={2.4} aria-hidden /> {tr('Backoff −', 'Backoff −')}{Number(ex.backoffPct) || DEFAULT_BACKOFF_PCT}%
                        </span>
                      )}
                      {dropCount(ex) > 0 && (
                        <span className="tech-tag">
                          <TrendingDown size={13} strokeWidth={2.4} aria-hidden /> {tr('Drop ×', 'Drop ×')}{dropCount(ex)}
                          {ex.dropOn === 'all' ? tr(' ogni serie', ' every set') : ex.dropOn === 'from' ? tr(' dalla {0}ª', ' from set {0}', [Math.min(Number(ex.dropFrom) || 2, Number(ex.sets) || 1)]) : ''}
                        </span>
                      )}
                    </div>
                    {ex.notes && <span className="muted small ellipsis">{ex.notes}</span>}
                  </div>
                  <span className="chev"><ChevronRight size={18} strokeWidth={2.2} aria-hidden /></span>
                </button>
                </SwipeRow>
              </div>
            )
          })}

          {day.exercises.length > 1 && (
            <p className="drag-hint">
              <GripVertical size={14} strokeWidth={2.2} aria-hidden /> {tr('Tieni premuto per spostare · scorri a sinistra per eliminare', 'Hold to move · swipe left to delete')}
            </p>
          )}

          <button
            className="btn dashed wide"
            onClick={() =>
              setEditing({
                exercise: { id: uid(), name: '', sets: 3, reps: '10', rest: 90, rir: '', notes: '', drops: 0, superset: false },
                isNew: true,
              })
            }
          >
            {tr('+ Aggiungi esercizio', '+ Add exercise')}
          </button>

          <div className="day-menu">
            <button
              className="btn small ghost"
              onClick={() => update((p) => ({ ...p, days: move(p.days, dayIndex, -1) }))}
              disabled={dayIndex === 0}
            >
              <ArrowLeft size={16} strokeWidth={2.2} aria-hidden /> {tr('Sposta', 'Move')}
            </button>
            <button
              className="btn small ghost"
              onClick={() => update((p) => ({ ...p, days: move(p.days, dayIndex, 1) }))}
              disabled={dayIndex === program.days.length - 1}
            >
              {tr('Sposta', 'Move')} <ArrowRight size={16} strokeWidth={2.2} aria-hidden />
            </button>
            <button className="btn small ghost" onClick={duplicateDay}>
              {tr('⧉ Duplica giorno', '⧉ Duplicate day')}
            </button>
            <button
              className="btn small danger-text"
              onClick={() =>
                setAsking({
                  title: tr('Eliminare "{0}"?', 'Delete "{0}"?', [day.name || tr('Senza nome', 'Untitled')]),
                  message: tr('Il giorno e i suoi {0} esercizi vengono tolti dal programma. Lo storico degli allenamenti resta.', 'The day and its {0} exercises are removed from the program. The workout history stays.', [day.exercises.length]),
                  run: removeDay,
                })
              }
            >
              {tr('Elimina giorno', 'Delete day')}
            </button>
          </div>
        </div>
      ) : (
        <div className="empty-day">{tr('Aggiungi un giorno per iniziare.', 'Add a day to get started.')}</div>
      )}

      <MesoCard program={program} update={update} />

      <button
        className="btn danger-text wide"
        style={{ marginTop: 24 }}
        onClick={() =>
          setAsking({
            title: tr('Eliminare "{0}"?', 'Delete "{0}"?', [program.name || tr('Programma', 'Program')]),
            message: tr('Il programma viene tolto. Lo storico degli allenamenti resta.', 'The program is removed. The workout history stays.'),
            run: removeProgram,
          })
        }
      >
        {tr('Elimina programma', 'Delete program')}
      </button>
      </>
      )}

      {editing && (
        <ExerciseSheet
          key={editing.exercise.id}
          initial={editing.exercise}
          isNew={editing.isNew}
          knownNames={knownNames}
          onSave={saveExercise}
          canSuperset={editing.isNew ? day.exercises.length > 0 : day.exercises.findIndex((e) => e.id === editing.exercise.id) > 0}
          onDelete={() =>
            setAsking({
              title: tr('Eliminare "{0}"?', 'Delete "{0}"?', [exName(editing.exercise.name) || tr('Esercizio', 'Exercise')]),
              message: tr('Lo togli da {0}. Lo storico degli allenamenti resta.', 'You remove it from {0}. The workout history stays.', [day.name || 'questo giorno']),
              run: () => deleteExercise(editing.exercise.id),
            })
          }
          onMove={(dir) => moveExercise(editing.exercise.id, dir)}
          onClose={() => setEditing(null)}
        />
      )}

      {asking && (
        <ConfirmSheet title={asking.title} message={asking.message} onConfirm={asking.run} onClose={() => setAsking(null)} />
      )}
    </>
  )
}
