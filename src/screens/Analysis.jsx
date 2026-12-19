import { tr, locale, toW, wUnit, isLb, fmtDate } from '../i18n.js'
import { X, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { MUSCLES, musclesOf, exName } from '../exercises.js'
import { INFO } from '../info.js'
import { DROP_SET_WEIGHT, isBackoff, backoffReps, dropCount, dropSetsPlanned, groupsOf } from '../techniques.js'

// ---------- Calcoli ----------

// "8" → 8, "8-10" → 9, "max" → null
const repsValue = (r) => {
  const nums = String(r ?? '').match(/\d+(\.\d+)?/g)
  if (!nums) return null
  const n = nums.map(Number)
  return n.reduce((a, b) => a + b, 0) / n.length
}
const round1 = (x) => Math.round(x * 10) / 10
const fmt = (x) => (Number.isInteger(round1(x)) ? String(round1(x)) : round1(x).toLocaleString(locale()))
// Asse del tonnellaggio: tonnellate in kg, migliaia di libbre in lb
const tonsLabel = (kg) => (isLb() ? `${Math.round(toW(kg) / 100) / 10}k` : `${Math.round(kg / 100) / 10}t`)
const SECONDS_PER_REP = 2 // stima del tempo di esecuzione di una ripetizione
const FALLBACK_REPS = 10 // reps non numeriche ("max"): ne conto 10
const DROP_SECONDS = 25 // scarico del peso + ripetizioni di un drop

export function analyzePlan(program) {
  const days = program.days
  const spw = Number(program.sessionsPerWeek) || days.length || 1
  const mult = days.length ? spw / days.length : 0 // quante volte a settimana si ripete ogni giorno

  const muscle = Object.fromEntries(MUSCLES.map((m) => [m.id, { direct: 0, indirect: 0, days: 0, maxSession: 0 }]))
  let weeklySets = 0
  let weeklyReps = 0
  let restSum = 0
  let restSets = 0
  let rirSum = 0
  let rirSets = 0
  let rirZeroSets = 0
  let baseSets = 0
  const tech = { supersets: 0, supersetExercises: 0, dropSets: 0, drops: 0, backoffSets: 0, topSets: 0 }
  const unmapped = []

  const perDay = days.map((day) => {
    const dayMuscle = {}
    let sets = 0
    let seconds = 0
    day.exercises.forEach((ex, idx) => {
      const base = Number(ex.sets) || 0
      // drop set: ogni riduzione conta mezza serie; le serie con drop sono a cedimento (RIR 0)
      const nDropSets = dropSetsPlanned(ex)
      const nDrops = nDropSets * dropCount(ex)
      const n = base + nDrops * DROP_SET_WEIGHT
      const reps = repsValue(ex.reps)
      // superset: nessun recupero se l'esercizio successivo è unito a questo
      const linkedNext = !!day.exercises[idx + 1]?.superset
      const rest = linkedNext ? 0 : Number(ex.rest) || 0
      sets += n
      baseSets += base * mult
      tech.dropSets += nDropSets * mult
      tech.drops += nDrops * mult
      if (isBackoff(ex) && base > 1) {
        tech.topSets += mult
        tech.backoffSets += (base - 1) * mult
      }
      const boReps = isBackoff(ex) ? repsValue(backoffReps(ex)) : null
      const r1 = reps || FALLBACK_REPS
      const setReps = boReps && base > 1 ? r1 + (base - 1) * boReps : base * r1
      seconds += setReps * SECONDS_PER_REP + nDrops * DROP_SECONDS + Math.max(0, base - 1) * rest
      if (reps) weeklyReps += (boReps && base > 1 ? reps + (base - 1) * boReps : base * reps) * mult
      if (rest) {
        restSum += rest * base
        restSets += base
      }
      const hasRir = ex.rir !== undefined && ex.rir !== '' && ex.rir !== null
      if (hasRir || nDropSets) {
        const normal = hasRir ? base - nDropSets : 0
        rirSum += (hasRir ? Number(ex.rir) : 0) * normal
        rirSets += normal + nDropSets
        rirZeroSets += nDropSets + (hasRir && Number(ex.rir) === 0 ? normal : 0)
      }
      const m = musclesOf(ex)
      if (!m.primary.length && !m.secondary.length) unmapped.push(exName(ex.name) || tr('Esercizio senza nome', 'Untitled exercise'))
      for (const id of m.primary) dayMuscle[id] = { ...(dayMuscle[id] || { d: 0, i: 0 }), d: (dayMuscle[id]?.d || 0) + n }
      for (const id of m.secondary) dayMuscle[id] = { ...(dayMuscle[id] || { d: 0, i: 0 }), i: (dayMuscle[id]?.i || 0) + n }
    })
    for (const [id, v] of Object.entries(dayMuscle)) {
      muscle[id].direct += v.d * mult
      muscle[id].indirect += v.i * mult
      if (v.d > 0) muscle[id].days += mult
      muscle[id].maxSession = Math.max(muscle[id].maxSession, v.d + v.i * 0.5)
    }
    weeklySets += sets * mult
    for (const g of groupsOf(day.exercises)) {
      if (g.length > 1) {
        tech.supersets += 1
        tech.supersetExercises += g.length
      }
    }
    return { id: day.id, name: day.name, sets, minutes: Math.round(seconds / 60) }
  })

  return {
    spw,
    mult,
    perDay,
    weeklySets,
    weeklyReps,
    avgRest: restSets ? restSum / restSets : null,
    avgRir: rirSets ? rirSum / rirSets : null,
    rirCoverage: baseSets ? (rirSets * mult) / baseSets : 0,
    tech,
    failurePlanned: rirSets ? rirZeroSets / rirSets : null,
    avgMinutes: perDay.length ? perDay.reduce((a, d) => a + d.minutes, 0) / perDay.length : 0,
    muscle,
    unmapped: [...new Set(unmapped)],
  }
}

// ---------- Componenti grafici ----------

export function zoneOf(m, v) {
  if (v < m.mev) return { id: 'low', label: tr('Sotto MEV', 'Below MEV'), icon: '▽' }
  if (v < m.mav[0]) return { id: 'mev', label: tr('Tra MEV e MAV', 'Between MEV and MAV'), icon: '○' }
  if (v <= m.mav[1]) return { id: 'mav', label: tr('In MAV', 'In MAV'), icon: '●' }
  if (v <= m.mrv) return { id: 'high', label: tr('Vicino a MRV', 'Near MRV'), icon: '△' }
  return { id: 'over', label: tr('Oltre MRV', 'Above MRV'), icon: '▲' }
}

export function MuscleBar({ m, data, selected, onSelect, onInfo }) {
  const total = data.direct + data.indirect * 0.5
  const max = Math.max(m.mrv * 1.15, total * 1.05)
  const pct = (x) => `${(x / max) * 100}%`
  const zone = zoneOf(m, total)
  return (
    <div className={`muscle-bar ${selected ? 'sel' : ''}`} role="button" tabIndex={0} onClick={onSelect}>
      <div className="mb-head">
        <span className="mb-name">{m.label}</span>
        <span className="mb-val">
          <b>{fmt(total)}</b> {tr('serie', 'sets')}
        </span>
        <span className={`zone-tag z-${zone.id}`}>
          {zone.icon} {zone.label}
        </span>
      </div>
      <div className="mb-track">
        <div className="mb-band" style={{ left: pct(m.mav[0]), width: pct(m.mav[1] - m.mav[0]) }} />
        <div className="mb-fill direct" style={{ width: pct(data.direct) }} />
        {data.indirect > 0 && (
          <div className="mb-fill indirect" style={{ left: `calc(${pct(data.direct)} + 2px)`, width: pct(data.indirect * 0.5) }} />
        )}
        {m.mev > 0 && <div className="mb-tick" style={{ left: pct(m.mev) }} />}
        <div className="mb-tick mrv" style={{ left: pct(m.mrv) }} />
      </div>
      {selected && (
        <div className="mb-detail">
          <span>
            {tr('Dirette', 'Direct')} <b>{fmt(data.direct)}</b>
          </span>
          <span>
            {tr('Indirette', 'Indirect')} <b>{fmt(data.indirect)}</b> {tr('(contano ×0,5)', '(count ×0.5)')}
          </span>
          <span>
            {tr('Frequenza', 'Frequency')} <b>{fmt(data.days)}×</b>{tr('/sett.', '/wk')} <InfoBtn k="frequency" onInfo={onInfo} />
          </span>
          <span>
            {tr('Max per seduta', 'Max per session')} <b>{fmt(data.maxSession)}</b>
          </span>
          <span className="muted">
            {tr('Riferimento: MEV', 'Reference: MEV')} {m.mev} {tr('· MAV', '· MAV')} {m.mav[0]}–{m.mav[1]} {tr('· MRV', '· MRV')} {m.mrv}
          </span>
        </div>
      )}
    </div>
  )
}

// Curva morbida monotona (Fritsch–Carlson): passa per tutti i punti senza "rimbalzi" oltre i valori reali
export function smoothPath(P) {
  if (P.length < 2) return ''
  if (P.length === 2) return `M${P[0][0]},${P[0][1]} L${P[1][0]},${P[1][1]}`
  const n = P.length
  const d = [], m = []
  for (let i = 0; i < n - 1; i++) d.push((P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]))
  m[0] = d[0]
  m[n - 1] = d[n - 2]
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue }
    const a = m[i] / d[i], b = m[i + 1] / d[i], h = a * a + b * b
    if (h > 9) { const t = 3 / Math.sqrt(h); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i] }
  }
  let path = `M${P[0][0]},${P[0][1]}`
  for (let i = 0; i < n - 1; i++) {
    const dx = (P[i + 1][0] - P[i][0]) / 3
    path += ` C${P[i][0] + dx},${P[i][1] + m[i] * dx} ${P[i + 1][0] - dx},${P[i + 1][1] - m[i + 1] * dx} ${P[i + 1][0]},${P[i + 1][1]}`
  }
  return path
}

let sparkId = 0
export function Sparkline({ pts }) {
  const [id] = useState(() => `spark-${++sparkId}`)
  const w = 84
  const h = 34
  const vals = pts.map((p) => p.v)
  const min = Math.min(...vals)
  const max = Math.max(...vals)
  const x = (i) => (pts.length === 1 ? w / 2 : 4 + (i / (pts.length - 1)) * (w - 8))
  const y = (v) => (max === min ? h / 2 : h - 5 - ((v - min) / (max - min)) * (h - 10))
  const P = pts.map((p, i) => [x(i), y(p.v)])
  const line = smoothPath(P)
  const area = line && `${line} L${P[P.length - 1][0]},${h} L${P[0][0]},${h} Z`
  return (
    <svg width={w} height={h} className="spark" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.28" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {area && <path d={area} fill={`url(#${id})`} />}
      <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={P[P.length - 1][0]} cy={P[P.length - 1][1]} r="4" fill="var(--accent)" stroke="#171a22" strokeWidth="2" />
    </svg>
  )
}

export function WeeklyBars({ weekly }) {
  const [sel, setSel] = useState(() => {
    for (let i = weekly.length - 1; i >= 0; i--) if (weekly[i].sessions > 0) return i
    return weekly.length - 1
  })
  const [metric, setMetric] = useState('tvl')
  const val = (w) => w[metric]
  const max = Math.max(...weekly.map(val), 1)
  const cur = weekly[sel]
  return (
    <div className="wbars">
      <div className="segmented mini-seg">
        <button className={metric === 'tvl' ? 'on' : ''} onClick={() => setMetric('tvl')}>
          {tr('Tonnellaggio', 'Tonnage')}
        </button>
        <button className={metric === 'sets' ? 'on' : ''} onClick={() => setMetric('sets')}>
          {tr('Serie', 'Sets')}
        </button>
      </div>
      <div className="wbars-readout">
        <span className="muted small">
          {tr('Sett. del', 'Week of')} {fmtDate(cur.start, { day: 'numeric', month: 'short' })}
        </span>
        <b>{metric === 'tvl' ? `${Math.round(toW(cur.tvl)).toLocaleString(locale())} ${wUnit()}` : tr('{0} serie', '{0} sets', [fmt(cur.sets)])}</b>
        <span className="muted small">
          {cur.sessions} {tr('sedute', 'sessions')}{cur.deload ? tr(' · scarico', ' · deload') : ''}
        </span>
      </div>
      <div className="wbars-plot">
        {[0.5, 1].map((t) => (
          <div key={t} className="wgrid" style={{ bottom: `${t * 100}%` }}>
            <span>{metric === 'tvl' ? tonsLabel(max * t) : Math.round(max * t)}</span>
          </div>
        ))}
        {(() => {
          const act = weekly.filter((w) => w.sessions > 0)
          if (act.length < 2) return null
          const avg = act.reduce((a, w) => a + val(w), 0) / act.length
          return (
            <div className="wavg" style={{ bottom: `${(avg / max) * 100}%` }}>
              <span>{metric === 'tvl' ? tonsLabel(avg) : Math.round(avg)}</span>
            </div>
          )
        })()}
        {weekly.map((w, i) => (
          <button
            key={i}
            className={`wbar ${i === sel ? 'sel' : ''} ${w.deload ? 'dl' : ''}`}
            onClick={() => setSel(i)}
            aria-label={metric === 'tvl' ? `${Math.round(toW(w.tvl))} ${wUnit()}` : tr('{0} serie', '{0} sets', [fmt(w.sets)])}
          >
            <span className="wbar-fill" style={{ height: `${Math.max((val(w) / max) * 100, val(w) ? 3 : 0)}%` }} />
          </button>
        ))}
      </div>
      <div className="wbars-axis muted">
        <span>{tr('8 sett. fa · tratteggio = media', '8 wk ago · dashed = average')}</span>
        {weekly.some((w) => w.deload) && (
          <span>
            <i className="lg" style={{ background: '#60a5fa' }} /> {tr('scarico', 'deload')}
          </span>
        )}
        <span>{tr('questa sett.', 'this wk')}</span>
      </div>
    </div>
  )
}

export function Kpi({ value, label, hint, info, onInfo }) {
  return (
    <button className="kpi" onClick={() => onInfo(info)}>
      <i className="info-dot">i</i>
      <b>{value}</b>
      <span>{label}</span>
      {hint && <span className="kpi-hint">{hint}</span>}
    </button>
  )
}

export function InfoBtn({ k, onInfo }) {
  return (
    <button className="info-btn" onClick={(e) => (e.stopPropagation(), onInfo(k))} aria-label={tr("Spiegazione", 'Explanation')}>
      i
    </button>
  )
}

export function Title({ children, k, onInfo }) {
  return (
    <div className="card-title">
      <strong>{children}</strong>
      <InfoBtn k={k} onInfo={onInfo} />
    </div>
  )
}

export function InfoSheet({ k, onClose }) {
  const info = INFO[k]
  if (!info) return null
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet info-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        <div className="sheet-head">
          <h2>{info.title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={tr("Chiudi", 'Close')}>
            <X size={20} strokeWidth={2.2} aria-hidden />
          </button>
        </div>
        <section>
          <h4>{info.labels?.[0] || tr("Cos'è", 'What it is')}</h4>
          <p>{info.what}</p>
        </section>
        <section>
          <h4>{info.labels?.[1] || tr('Come si calcola', 'How it\'s calculated')}</h4>
          <p>{info.how}</p>
        </section>
        <section>
          <h4>{info.labels?.[2] || tr('Come leggerlo', 'How to read it')}</h4>
          <p>{info.read}</p>
        </section>
        <button className="btn primary wide" onClick={onClose}>
          {tr('Ho capito', 'Got it')}
        </button>
      </div>
    </div>
  )
}

// ---------- Schermata ----------

export default function Analysis({ program, history, update, go }) {
  const plan = useMemo(() => analyzePlan(program), [program])
  const hasHistory = history.some((w) => w.programName === program.name)
  const [selMuscle, setSelMuscle] = useState(null)
  const [info, setInfo] = useState(null)

  const trained = MUSCLES.filter((m) => plan.muscle[m.id].direct + plan.muscle[m.id].indirect > 0)
  const untrained = MUSCLES.filter((m) => plan.muscle[m.id].direct + plan.muscle[m.id].indirect === 0)
  const maxDaySets = Math.max(...plan.perDay.map((d) => d.sets), 1)

  const warnings = []
  for (const m of trained) {
    const d = plan.muscle[m.id]
    const total = d.direct + d.indirect * 0.5
    if (total < m.mev) warnings.push(tr('{0}: {1} serie, sotto il volume minimo indicativo ({2}).', '{0}: {1} sets, below the indicative minimum volume ({2}).', [m.label, fmt(total), m.mev]))
    if (total > m.mrv) warnings.push(tr('{0}: {1} serie, oltre il volume massimo recuperabile indicativo ({2}).', '{0}: {1} sets, above the indicative maximum recoverable volume ({2}).', [m.label, fmt(total), m.mrv]))
    if (d.maxSession > 10) warnings.push(tr('{0}: {1} serie in una sola seduta. Valuta di distribuirle su più giorni.', '{0}: {1} sets in a single session. Consider spreading them over more days.', [m.label, fmt(d.maxSession)]))
  }
  for (const m of untrained) if (m.mev > 0) warnings.push(tr('{0}: nessuna serie nella scheda.', '{0}: no sets in the plan.', [m.label]))
  if (plan.unmapped.length) warnings.push(tr('Esercizi senza muscoli assegnati (esclusi dal calcolo): {0}.', 'Exercises with no muscles assigned (excluded from the calculation): {0}.', [plan.unmapped.join(', ')]))

  return (
    <div className="analysis">
      <div className="card spw">
        <div>
          <div className="card-title">
            <strong>{tr('Allenamenti a settimana', 'Workouts per week')}</strong>
            <InfoBtn k="spw" onInfo={setInfo} />
          </div>
          <div className="muted small">
            {tr('I', 'The')} {program.days.length} {tr('giorni si ripetono a rotazione', 'days repeat in rotation')}{plan.mult !== 1 ? tr(' (ognuno {0}× a settimana)', ' (each {0}× per week)', [fmt(plan.mult)]) : ''}
          </div>
        </div>
        <div className="stepper">
          <button className="step-btn" onClick={() => update((p) => ({ ...p, sessionsPerWeek: Math.max(1, plan.spw - 1) }))}>
            −
          </button>
          <span className="val small-val">{plan.spw}</span>
          <button className="step-btn" onClick={() => update((p) => ({ ...p, sessionsPerWeek: Math.min(14, plan.spw + 1) }))}>
            +
          </button>
        </div>
      </div>

      <h2 className="section-title">{tr('Previsione dalla scheda · settimana tipo', 'Forecast from the plan · typical week')}</h2>
      <div className="kpis">
        <Kpi value={fmt(plan.weeklySets)} info="weeklySets" onInfo={setInfo} label={tr("serie / sett.", 'sets / wk')} />
        <Kpi value={Math.round(plan.weeklyReps).toLocaleString(locale())} info="weeklyReps" onInfo={setInfo} label={tr("reps / sett.", 'reps / wk')} />
        <Kpi value={plan.avgRest ? `${Math.round(plan.avgRest)}s` : '—'} info="avgRest" onInfo={setInfo} label={tr("recupero medio", 'average rest')} />
        <Kpi value={`~${Math.round(plan.avgMinutes)}′`} info="duration" onInfo={setInfo} label={tr("durata seduta", 'session length')} hint={tr('stima', 'estimate')} />
        <Kpi
          value={plan.avgRir != null ? fmt(plan.avgRir) : '—'}
          info="rirTarget" onInfo={setInfo} label={tr("RIR target medio", 'average target RIR')}
          hint={plan.avgRir == null ? tr('non impostato', 'not set') : plan.rirCoverage < 1 ? tr('su {0}% serie', 'on {0}% of sets', [Math.round(plan.rirCoverage * 100)]) : null}
        />
        <Kpi
          value={plan.failurePlanned != null ? `${Math.round(plan.failurePlanned * 100)}%` : '—'}
          info="failurePlanned" onInfo={setInfo} label={tr("serie a cedimento", 'sets to failure')}
          hint={tr('pianificate', 'planned')}
        />
      </div>

      {(plan.tech.supersets > 0 || plan.tech.dropSets > 0 || plan.tech.topSets > 0) && (
        <div className="card">
          <Title k="techniques" onInfo={setInfo}>
            {tr('Tecniche di intensità', 'Intensity techniques')}
          </Title>
          <div className="tech-grid">
            {plan.tech.supersets > 0 && (
              <div>
                <b>{plan.tech.supersets}</b>
                <span>{tr('superset', 'supersets')}</span>
                <span className="muted small">{plan.tech.supersetExercises} {tr('esercizi', 'exercises')}</span>
              </div>
            )}
            {plan.tech.dropSets > 0 && (
              <div>
                <b>{fmt(plan.tech.dropSets)}</b>
                <span>{tr('drop set / sett.', 'drop sets / wk')}</span>
                <span className="muted small">{fmt(plan.tech.drops)} {tr('drop = +', 'drops = +')}{fmt(plan.tech.drops * DROP_SET_WEIGHT)} {tr('serie', 'sets')}</span>
              </div>
            )}
            {plan.tech.topSets > 0 && (
              <div>
                <b>{fmt(plan.tech.topSets)} + {fmt(plan.tech.backoffSets)}</b>
                <span>{tr('top + backoff / sett.', 'top + backoff / wk')}</span>
                <span className="muted small">{tr('serie normali', 'straight sets')}</span>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="card">
        <Title k="muscleSets" onInfo={setInfo}>
          {tr('Serie settimanali per muscolo', 'Weekly sets per muscle')}
        </Title>
        <div className="legend small">
          <span>
            <i className="lg direct" /> {tr('Dirette', 'Direct')}
          </span>
          <span>
            <i className="lg indirect" /> {tr('Indirette ×0,5', 'Indirect ×0.5')}
          </span>
          <span>
            <i className="lg band" /> {tr('Fascia MAV', 'MAV band')}
          </span>
          <span>
            <i className="lg tick" /> {tr('MEV / MRV', 'MEV / MRV')}
          </span>
          <button className="link-btn" onClick={() => setInfo('landmarks')}>
            {tr('Cosa sono MEV, MAV, MRV?', 'What are MEV, MAV, MRV?')}
          </button>
        </div>
        {trained.length === 0 && <p className="muted small">{tr('Aggiungi esercizi alla scheda per vedere il volume.', 'Add exercises to the plan to see the volume.')}</p>}
        {trained.map((m) => (
          <MuscleBar
            key={m.id}
            m={m}
            data={plan.muscle[m.id]}
            onInfo={setInfo}
            selected={selMuscle === m.id}
            onSelect={() => setSelMuscle(selMuscle === m.id ? null : m.id)}
          />
        ))}
        <p className="muted small note">
          {tr('Tocca un muscolo per il dettaglio. MEV, MAV e MRV sono valori indicativi (Renaissance Periodization), non soglie universali: variano con esperienza, esercizi e recupero.', 'Tap a muscle for details. MEV, MAV and MRV are indicative values (Renaissance Periodization), not universal thresholds: they vary with experience, exercises and recovery.')}
        </p>
      </div>

      <div className="card">
        <Title k="distribution" onInfo={setInfo}>
          {tr('Distribuzione per seduta', 'Distribution per session')}
        </Title>
        {plan.perDay.map((d) => (
          <div key={d.id} className="dist-row">
            <span className="dist-name ellipsis">{d.name}</span>
            <div className="dist-track">
              <div className="dist-fill" style={{ width: `${(d.sets / maxDaySets) * 100}%` }} />
            </div>
            <span className="dist-val">
              {fmt(d.sets)} {tr('serie · ~', 'sets · ~')}{d.minutes}′
            </span>
          </div>
        ))}
      </div>

      {warnings.length > 0 && (
        <div className="card warn-card">
          <strong>{tr('Da controllare', 'To check')}</strong>
          <ul>
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <button className="card link-card" onClick={() => go('history', { tab: 'analysis', prog: hasHistory ? program.name : null })}>
        <span>
          <strong>{tr('Quello che hai fatto davvero', 'What you actually did')}</strong>
          <span className="muted small">
            {tr('Serie fatte per muscolo, recupero, RIR reale, tonnellaggio e forza stimata sono nello Storico, nella vista Analisi.', 'Sets done per muscle, recovery, actual RIR, tonnage and estimated strength are in History, in the Analysis view.')}
          </span>
        </span>
        <ChevronRight size={20} strokeWidth={2.2} aria-hidden />
      </button>

      {info && <InfoSheet k={info} onClose={() => setInfo(null)} />}

      <p className="muted small note">
        {tr('Non calcolati perché non ricavabili in modo attendibile da questi dati: fatica effettiva, rapporto stimolo/fatica, MEV/MAV/MRV personali, tensione meccanica.', 'Not calculated because they can\'t be reliably derived from this data: actual fatigue, stimulus-to-fatigue ratio, personal MEV/MAV/MRV, mechanical tension.')}
      </p>
    </div>
  )
}
