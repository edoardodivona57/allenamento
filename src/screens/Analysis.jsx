import { X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { MUSCLES, muscleById, musclesOf } from '../exercises.js'
import { RIR_OPTIONS } from '../store.js'
import { INFO } from '../info.js'
import { DROP_SET_WEIGHT, isBackoff, backoffReps, dropCount, dropSetsPlanned, effectiveSets, setTonnage, doneDrops, groupsOf } from '../techniques.js'

// ---------- Calcoli ----------

// "8" → 8, "8-10" → 9, "max" → null
const repsValue = (r) => {
  const nums = String(r ?? '').match(/\d+(\.\d+)?/g)
  if (!nums) return null
  const n = nums.map(Number)
  return n.reduce((a, b) => a + b, 0) / n.length
}
const round1 = (x) => Math.round(x * 10) / 10
const fmt = (x) => (Number.isInteger(round1(x)) ? String(round1(x)) : round1(x).toLocaleString('it-IT'))
const epley = (w, r) => w * (1 + r / 30)
const weekStart = (iso) => {
  const d = new Date(iso)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const WORK_SECONDS_PER_SET = 40 // stima del tempo di esecuzione di una serie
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
      // superserie: nessun recupero se l'esercizio successivo è unito a questo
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
      seconds += base * WORK_SECONDS_PER_SET + nDrops * DROP_SECONDS + Math.max(0, base - 1) * rest
      const boReps = isBackoff(ex) ? repsValue(backoffReps(ex)) : null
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
      if (!m.primary.length && !m.secondary.length) unmapped.push(ex.name || 'Esercizio senza nome')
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

function analyzeHistory(program, history) {
  const sessions = history.filter((w) => w.programId === program.id).slice().reverse() // dalla più vecchia
  if (!sessions.length) return null

  const sets = sessions.flatMap((w) => w.exercises.flatMap((e) => e.setsLog.filter((s) => s.done)))
  const withRir = sets.filter((s) => s.rir !== null && s.rir !== undefined)
  const rirDist = RIR_OPTIONS.map((o) => ({ ...o, n: withRir.filter((s) => s.rir === o.v).length }))

  // Tonnellaggio per settimana (ultime 8)
  const weeks = new Map()
  for (const w of sessions) {
    const k = weekStart(w.startedAt).getTime()
    const tvl = w.exercises.reduce(
      (t, e) => t + e.setsLog.filter((s) => s.done).reduce((a, s) => a + setTonnage(s), 0),
      0
    )
    const nSets = w.exercises.reduce((t, e) => t + effectiveSets(e), 0)
    const cur = weeks.get(k) || { tvl: 0, sessions: 0, sets: 0, deload: false }
    weeks.set(k, { tvl: cur.tvl + tvl, sessions: cur.sessions + 1, sets: cur.sets + nSets, deload: cur.deload || !!w.deload })
  }
  const last = weekStart(new Date().toISOString()).getTime()
  const weekly = []
  for (let i = 7; i >= 0; i--) {
    const k = last - i * 7 * 86400000
    weekly.push({ start: new Date(k), ...(weeks.get(k) || { tvl: 0, sessions: 0, sets: 0, deload: false }) })
  }
  const last4 = weekly.slice(-4)

  // e1RM per esercizio (miglior serie di ogni sessione, solo serie fino a 12 reps)
  const e1rm = new Map()
  for (const w of sessions) {
    for (const e of w.exercises) {
      let best = 0
      for (const s of e.setsLog) {
        const wt = Number(s.weight)
        const r = Number(s.reps)
        if (s.done && wt > 0 && r > 0 && r <= 12) best = Math.max(best, epley(wt, r))
      }
      if (best > 0) {
        const key = e.name.trim()
        e1rm.set(key, [...(e1rm.get(key) || []), { date: w.startedAt, v: best }])
      }
    }
  }

  return {
    count: sessions.length,
    totalSets: sessions.reduce((t, w) => t + w.exercises.reduce((a, e) => a + effectiveSets(e), 0), 0),
    weekly,
    sessionsPerWeek: last4.reduce((a, w) => a + w.sessions, 0) / 4,
    withRir: withRir.length,
    avgRir: withRir.length ? withRir.reduce((a, s) => a + s.rir, 0) / withRir.length : null,
    failureRate: withRir.length ? rirDist[0].n / withRir.length : null,
    // i drop sono sempre a cedimento: ognuno vale mezza serie efficace
    nearFailure: withRir.filter((s) => s.rir <= 2).length + sets.reduce((a, s) => a + doneDrops(s).length * DROP_SET_WEIGHT, 0),
    rirDist,
    e1rm: [...e1rm.entries()].map(([name, pts]) => ({ name, pts })),
  }
}

// ---------- Componenti grafici ----------

export function zoneOf(m, v) {
  if (v < m.mev) return { id: 'low', label: 'Sotto MEV', icon: '▽' }
  if (v < m.mav[0]) return { id: 'mev', label: 'Tra MEV e MAV', icon: '○' }
  if (v <= m.mav[1]) return { id: 'mav', label: 'In MAV', icon: '●' }
  if (v <= m.mrv) return { id: 'high', label: 'Vicino a MRV', icon: '△' }
  return { id: 'over', label: 'Oltre MRV', icon: '▲' }
}

function MuscleBar({ m, data, selected, onSelect, onInfo }) {
  const total = data.direct + data.indirect * 0.5
  const max = Math.max(m.mrv * 1.15, total * 1.05)
  const pct = (x) => `${(x / max) * 100}%`
  const zone = zoneOf(m, total)
  return (
    <div className={`muscle-bar ${selected ? 'sel' : ''}`} role="button" tabIndex={0} onClick={onSelect}>
      <div className="mb-head">
        <span className="mb-name">{m.label}</span>
        <span className="mb-val">
          <b>{fmt(total)}</b> serie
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
            Dirette <b>{fmt(data.direct)}</b>
          </span>
          <span>
            Indirette <b>{fmt(data.indirect)}</b> (contano ×0,5)
          </span>
          <span>
            Frequenza <b>{fmt(data.days)}×</b>/sett. <InfoBtn k="frequency" onInfo={onInfo} />
          </span>
          <span>
            Max per seduta <b>{fmt(data.maxSession)}</b>
          </span>
          <span className="muted">
            Riferimento: MEV {m.mev} · MAV {m.mav[0]}–{m.mav[1]} · MRV {m.mrv}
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

function WeeklyBars({ weekly }) {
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
          Tonnellaggio
        </button>
        <button className={metric === 'sets' ? 'on' : ''} onClick={() => setMetric('sets')}>
          Serie
        </button>
      </div>
      <div className="wbars-readout">
        <span className="muted small">
          Sett. del {cur.start.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })}
        </span>
        <b>{metric === 'tvl' ? `${Math.round(cur.tvl).toLocaleString('it-IT')} kg` : `${fmt(cur.sets)} serie`}</b>
        <span className="muted small">
          {cur.sessions} sedute{cur.deload ? ' · scarico' : ''}
        </span>
      </div>
      <div className="wbars-plot">
        {[0.5, 1].map((t) => (
          <div key={t} className="wgrid" style={{ bottom: `${t * 100}%` }}>
            <span>{metric === 'tvl' ? `${Math.round((max * t) / 100) / 10}t` : Math.round(max * t)}</span>
          </div>
        ))}
        {(() => {
          const act = weekly.filter((w) => w.sessions > 0)
          if (act.length < 2) return null
          const avg = act.reduce((a, w) => a + val(w), 0) / act.length
          return (
            <div className="wavg" style={{ bottom: `${(avg / max) * 100}%` }}>
              <span>{metric === 'tvl' ? `${Math.round(avg / 100) / 10}t` : Math.round(avg)}</span>
            </div>
          )
        })()}
        {weekly.map((w, i) => (
          <button
            key={i}
            className={`wbar ${i === sel ? 'sel' : ''} ${w.deload ? 'dl' : ''}`}
            onClick={() => setSel(i)}
            aria-label={metric === 'tvl' ? `${Math.round(w.tvl)} kg` : `${fmt(w.sets)} serie`}
          >
            <span className="wbar-fill" style={{ height: `${Math.max((val(w) / max) * 100, val(w) ? 3 : 0)}%` }} />
          </button>
        ))}
      </div>
      <div className="wbars-axis muted">
        <span>8 sett. fa · tratteggio = media</span>
        {weekly.some((w) => w.deload) && (
          <span>
            <i className="lg" style={{ background: '#60a5fa' }} /> scarico
          </span>
        )}
        <span>questa sett.</span>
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
    <button className="info-btn" onClick={(e) => (e.stopPropagation(), onInfo(k))} aria-label="Spiegazione">
      i
    </button>
  )
}

function Title({ children, k, onInfo }) {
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
          <button className="icon-btn" onClick={onClose} aria-label="Chiudi">
            <X size={20} strokeWidth={2.2} aria-hidden />
          </button>
        </div>
        <section>
          <h4>{info.labels?.[0] || "Cos'è"}</h4>
          <p>{info.what}</p>
        </section>
        <section>
          <h4>{info.labels?.[1] || 'Come si calcola'}</h4>
          <p>{info.how}</p>
        </section>
        <section>
          <h4>{info.labels?.[2] || 'Come leggerlo'}</h4>
          <p>{info.read}</p>
        </section>
        <button className="btn primary wide" onClick={onClose}>
          Ho capito
        </button>
      </div>
    </div>
  )
}

// ---------- Schermata ----------

export default function Analysis({ program, history, update, bodyWeight }) {
  const plan = useMemo(() => analyzePlan(program), [program])
  const hist = useMemo(() => analyzeHistory(program, history), [program, history])
  const [selMuscle, setSelMuscle] = useState(null)
  const [info, setInfo] = useState(null)

  const trained = MUSCLES.filter((m) => plan.muscle[m.id].direct + plan.muscle[m.id].indirect > 0)
  const untrained = MUSCLES.filter((m) => plan.muscle[m.id].direct + plan.muscle[m.id].indirect === 0)
  const maxDaySets = Math.max(...plan.perDay.map((d) => d.sets), 1)

  const warnings = []
  for (const m of trained) {
    const d = plan.muscle[m.id]
    const total = d.direct + d.indirect * 0.5
    if (total < m.mev) warnings.push(`${m.label}: ${fmt(total)} serie, sotto il volume minimo indicativo (${m.mev}).`)
    if (total > m.mrv) warnings.push(`${m.label}: ${fmt(total)} serie, oltre il volume massimo recuperabile indicativo (${m.mrv}).`)
    if (d.maxSession > 10) warnings.push(`${m.label}: ${fmt(d.maxSession)} serie in una sola seduta. Valuta di distribuirle su più giorni.`)
  }
  for (const m of untrained) if (m.mev > 0) warnings.push(`${m.label}: nessuna serie nella scheda.`)
  if (plan.unmapped.length) warnings.push(`Esercizi senza muscoli assegnati (esclusi dal calcolo): ${plan.unmapped.join(', ')}.`)

  return (
    <div className="analysis">
      <div className="card spw">
        <div>
          <div className="card-title">
            <strong>Allenamenti a settimana</strong>
            <InfoBtn k="spw" onInfo={setInfo} />
          </div>
          <div className="muted small">
            I {program.days.length} giorni si ripetono a rotazione{plan.mult !== 1 ? ` (ognuno ${fmt(plan.mult)}× a settimana)` : ''}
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

      <h2 className="section-title">Dalla scheda · settimana tipo</h2>
      <div className="kpis">
        <Kpi value={fmt(plan.weeklySets)} info="weeklySets" onInfo={setInfo} label="serie / sett." />
        <Kpi value={Math.round(plan.weeklyReps).toLocaleString('it-IT')} info="weeklyReps" onInfo={setInfo} label="reps / sett." />
        <Kpi value={plan.avgRest ? `${Math.round(plan.avgRest)}s` : '—'} info="avgRest" onInfo={setInfo} label="recupero medio" />
        <Kpi value={`~${Math.round(plan.avgMinutes)}′`} info="duration" onInfo={setInfo} label="durata seduta" hint="stima" />
        <Kpi
          value={plan.avgRir != null ? fmt(plan.avgRir) : '—'}
          info="rirTarget" onInfo={setInfo} label="RIR target medio"
          hint={plan.avgRir == null ? 'non impostato' : plan.rirCoverage < 1 ? `su ${Math.round(plan.rirCoverage * 100)}% serie` : null}
        />
        <Kpi
          value={plan.failurePlanned != null ? `${Math.round(plan.failurePlanned * 100)}%` : '—'}
          info="failurePlanned" onInfo={setInfo} label="serie a cedimento"
          hint="pianificate"
        />
      </div>

      {(plan.tech.supersets > 0 || plan.tech.dropSets > 0 || plan.tech.topSets > 0) && (
        <div className="card">
          <Title k="techniques" onInfo={setInfo}>
            Tecniche di intensità
          </Title>
          <div className="tech-grid">
            {plan.tech.supersets > 0 && (
              <div>
                <b>{plan.tech.supersets}</b>
                <span>superserie</span>
                <span className="muted small">{plan.tech.supersetExercises} esercizi</span>
              </div>
            )}
            {plan.tech.dropSets > 0 && (
              <div>
                <b>{fmt(plan.tech.dropSets)}</b>
                <span>drop set / sett.</span>
                <span className="muted small">{fmt(plan.tech.drops)} drop = +{fmt(plan.tech.drops * DROP_SET_WEIGHT)} serie</span>
              </div>
            )}
            {plan.tech.topSets > 0 && (
              <div>
                <b>{fmt(plan.tech.topSets)} + {fmt(plan.tech.backoffSets)}</b>
                <span>top + backoff / sett.</span>
                <span className="muted small">serie normali</span>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="card">
        <Title k="muscleSets" onInfo={setInfo}>
          Serie settimanali per muscolo
        </Title>
        <div className="legend small">
          <span>
            <i className="lg direct" /> Dirette
          </span>
          <span>
            <i className="lg indirect" /> Indirette ×0,5
          </span>
          <span>
            <i className="lg band" /> Fascia MAV
          </span>
          <span>
            <i className="lg tick" /> MEV / MRV
          </span>
          <button className="link-btn" onClick={() => setInfo('landmarks')}>
            Cosa sono MEV, MAV, MRV?
          </button>
        </div>
        {trained.length === 0 && <p className="muted small">Aggiungi esercizi alla scheda per vedere il volume.</p>}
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
          Tocca un muscolo per il dettaglio. MEV, MAV e MRV sono valori indicativi (Renaissance Periodization), non soglie
          universali: variano con esperienza, esercizi e recupero.
        </p>
      </div>

      <div className="card">
        <Title k="distribution" onInfo={setInfo}>
          Distribuzione per seduta
        </Title>
        {plan.perDay.map((d) => (
          <div key={d.id} className="dist-row">
            <span className="dist-name ellipsis">{d.name}</span>
            <div className="dist-track">
              <div className="dist-fill" style={{ width: `${(d.sets / maxDaySets) * 100}%` }} />
            </div>
            <span className="dist-val">
              {fmt(d.sets)} serie · ~{d.minutes}′
            </span>
          </div>
        ))}
      </div>

      {warnings.length > 0 && (
        <div className="card warn-card">
          <strong>Da controllare</strong>
          <ul>
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <h2 className="section-title">Dagli allenamenti registrati</h2>
      {!hist ? (
        <div className="empty-day">
          Registra qualche allenamento con questo programma per vedere tonnellaggio, RIR reale e progressione della forza.
        </div>
      ) : (
        <>
          <div className="kpis">
            <Kpi value={hist.count} info="sessions" onInfo={setInfo} label="sedute" />
            <Kpi value={fmt(hist.sessionsPerWeek)} info="sessions" onInfo={setInfo} label="sedute / sett." hint="ultime 4 sett." />
            <Kpi value={fmt(hist.totalSets)} info="doneSets" onInfo={setInfo} label="serie fatte" />
            <Kpi value={hist.avgRir != null ? fmt(hist.avgRir) : '—'} info="avgRir" onInfo={setInfo} label="RIR medio reale" hint={hist.avgRir == null ? 'segna il RIR' : null} />
            <Kpi
              value={hist.failureRate != null ? `${Math.round(hist.failureRate * 100)}%` : '—'}
              info="failureRate" onInfo={setInfo} label="a cedimento"
              hint="RIR 0"
            />
            <Kpi value={hist.withRir ? fmt(hist.nearFailure) : '—'} info="effectiveSets" onInfo={setInfo} label="serie efficaci" hint="stima: RIR ≤ 2" />
          </div>

          <div className="card">
            <Title k="tonnage" onInfo={setInfo}>
              Volume settimana per settimana
            </Title>
            <span className="muted small">Tonnellaggio (peso × reps) o serie fatte. Tocca una barra.</span>
            <WeeklyBars weekly={hist.weekly} />
          </div>

          {hist.withRir > 0 && (
            <div className="card">
              <Title k="rirDist" onInfo={setInfo}>
                Distribuzione del RIR
              </Title>
              <span className="muted small">Su {hist.withRir} serie in cui hai segnato il RIR</span>
              <div className="rir-stack">
                {hist.rirDist
                  .filter((o) => o.n > 0)
                  .map((o) => (
                    <div key={o.v} style={{ flex: o.n, background: o.color }} title={`${o.text}: ${o.n}`} />
                  ))}
              </div>
              <div className="rir-legend">
                {hist.rirDist.map((o) => (
                  <span key={o.v}>
                    <i style={{ background: o.color }} /> RIR {o.label}{' '}
                    <b>{Math.round((o.n / hist.withRir) * 100)}%</b>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="card">
            <Title k="e1rm" onInfo={setInfo}>
              Forza stimata (e1RM)
            </Title>
            {bodyWeight ? (
              <button className="link-btn" style={{ alignSelf: 'flex-start' }} onClick={() => setInfo('relStrength')}>
                Forza relativa al peso corporeo ({fmt(bodyWeight)} kg): cos'è?
              </button>
            ) : (
              <span className="muted small">Inserisci il peso nel Profilo per vedere la forza relativa.</span>
            )}
            <span className="muted small">Formula di Epley sulla serie migliore di ogni seduta, solo serie fino a 12 reps.</span>
            {hist.e1rm.length === 0 && <p className="muted small">Inserisci peso e reps per vedere la progressione.</p>}
            {hist.e1rm.map(({ name, pts }) => {
              const lastV = pts[pts.length - 1].v
              const diff = pts.length > 1 ? (lastV / pts[0].v - 1) * 100 : null
              return (
                <div key={name} className="e1rm-row">
                  <div className="e1rm-info">
                    <span className="ellipsis">{name}</span>
                    <span className="muted small">
                      {pts.length} sedute
                      {diff != null && (
                        <span className={diff >= 0 ? 'up' : 'down'}>
                          {' '}
                          · {diff >= 0 ? '▲' : '▼'} {fmt(Math.abs(diff))}%
                        </span>
                      )}
                    </span>
                  </div>
                  <Sparkline pts={pts} />
                  <div className="e1rm-vals">
                    <b className="e1rm-val">{fmt(lastV)} kg</b>
                    {bodyWeight && <span className="muted small">{fmt(lastV / bodyWeight).replace('.', ',')}× peso</span>}
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}

      {info && <InfoSheet k={info} onClose={() => setInfo(null)} />}

      <p className="muted small note">
        Non calcolati perché non ricavabili in modo attendibile da questi dati: fatica effettiva, rapporto stimolo/fatica,
        MEV/MAV/MRV personali, tensione meccanica.
      </p>
    </div>
  )
}
