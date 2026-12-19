import { tr, locale, wUnit, showW } from '../i18n.js'
import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { muscleById, exName } from '../exercises.js'
import { RIR_OPTIONS } from '../store.js'
import { DROP_SET_WEIGHT, effectiveSets, setTonnage, doneDrops, groupsOf, isBackoff } from '../techniques.js'
import { period, periodLabel, recap, recoveryStatus, weekStart } from '../recap.js'
import { InfoSheet, InfoBtn, Kpi, Title, Sparkline, WeeklyBars, zoneOf } from './Analysis.jsx'
import { WeekStrip, MonthGrid, SessionRow, RecoveryBars, gapClass } from './Recap.jsx'

// Analisi di quello che hai fatto davvero (dallo storico), per periodo e programma.
// La previsione della scheda (serie pianificate vs MEV/MRV) resta nell'Analisi del programma.

const round1 = (x) => Math.round(x * 10) / 10
const fmt = (x) => (Number.isInteger(round1(x)) ? String(round1(x)) : round1(x).toLocaleString(locale()))
const epley = (w, r) => w * (1 + r / 30)
const doneSets = (sessions) => sessions.flatMap((w) => w.exercises.flatMap((e) => e.setsLog.filter((s) => s.done)))

// RIR, cedimento e tecniche delle sedute di un periodo
function effortStats(sessions) {
  const sets = doneSets(sessions)
  const withRir = sets.filter((s) => s.rir !== null && s.rir !== undefined)
  const rirDist = RIR_OPTIONS.map((o) => ({ ...o, n: withRir.filter((s) => s.rir === o.v).length }))
  const tech = { supersets: 0, dropSets: 0, drops: 0, topSets: 0, backoffSets: 0 }
  for (const w of sessions) {
    // groupsOf restituisce gli indici degli esercizi, non gli esercizi
    for (const g of groupsOf(w.exercises)) if (g.length > 1 && g.some((i) => w.exercises[i].setsLog.some((s) => s.done))) tech.supersets++
    for (const e of w.exercises) {
      for (const s of e.setsLog) {
        const d = doneDrops(s).length
        if (d) {
          tech.dropSets++
          tech.drops += d
        }
      }
      const done = e.setsLog.filter((s) => s.done).length
      if (isBackoff(e) && done > 1) {
        tech.topSets++
        tech.backoffSets += done - 1
      }
    }
  }
  return {
    withRir: withRir.length,
    avgRir: withRir.length ? withRir.reduce((a, s) => a + s.rir, 0) / withRir.length : null,
    failureRate: withRir.length ? rirDist[0].n / withRir.length : null,
    nearFailure: withRir.filter((s) => s.rir <= 2).length + sets.reduce((a, s) => a + doneDrops(s).length * DROP_SET_WEIGHT, 0),
    rirDist,
    tech,
  }
}

// Andamento: tonnellaggio/serie delle ultime 8 settimane ed e1RM per esercizio
function trends(sessions) {
  const asc = sessions.slice().sort((a, b) => new Date(a.startedAt) - new Date(b.startedAt))
  const weeks = new Map()
  for (const w of asc) {
    const k = weekStart(w.startedAt).getTime()
    const tvl = w.exercises.reduce((t, e) => t + e.setsLog.filter((s) => s.done).reduce((a, s) => a + setTonnage(s), 0), 0)
    const nSets = w.exercises.reduce((t, e) => t + effectiveSets(e), 0)
    const cur = weeks.get(k) || { tvl: 0, sessions: 0, sets: 0, deload: false }
    weeks.set(k, { tvl: cur.tvl + tvl, sessions: cur.sessions + 1, sets: cur.sets + nSets, deload: cur.deload || !!w.deload })
  }
  const last = weekStart(new Date()).getTime()
  const weekly = []
  for (let i = 7; i >= 0; i--) {
    const k = last - i * 7 * 86400000
    weekly.push({ start: new Date(k), ...(weeks.get(k) || { tvl: 0, sessions: 0, sets: 0, deload: false }) })
  }
  const e1rm = new Map()
  for (const w of asc) {
    for (const e of w.exercises) {
      let best = 0
      for (const s of e.setsLog) {
        const wt = Number(s.weight)
        const r = Number(s.reps)
        if (s.done && wt > 0 && r > 0 && r <= 12) best = Math.max(best, epley(wt, r))
      }
      if (best > 0) {
        const key = exName(e.name.trim())
        e1rm.set(key, [...(e1rm.get(key) || []), { date: w.startedAt, v: best }])
      }
    }
  }
  return {
    weekly,
    e1rm: [...e1rm.entries()].map(([name, pts]) => ({ name, pts })).sort((a, b) => b.pts.length - a.pts.length),
  }
}

// Serie fatte per muscolo rispetto ai riferimenti MEV/MAV/MRV, con frequenza e riposo medio tra le sedute
function DoneMuscleBar({ m, row, month, selected, onSelect, onInfo }) {
  const ref = muscleById[m.id]
  const total = month ? m.perWeek : m.stim
  const max = Math.max((ref?.mrv || 10) * 1.15, total * 1.05)
  const pct = (x) => `${(x / max) * 100}%`
  const k = month ? 1 / row.weeks : 1
  const zone = ref && zoneOf(ref, total)
  return (
    <div className={`muscle-bar ${selected ? 'sel' : ''}`} role="button" tabIndex={0} onClick={onSelect}>
      <div className="mb-head">
        <span className="mb-name">{ref?.label || m.id}</span>
        <span className="mb-val">
          <b>{fmt(total)}</b> {tr('serie', 'sets')}
        </span>
        {zone && (
          <span className={`zone-tag z-${zone.id}`}>
            {zone.icon} {zone.label}
          </span>
        )}
      </div>
      {ref && (
        <div className="mb-track">
          <div className="mb-band" style={{ left: pct(ref.mav[0]), width: pct(ref.mav[1] - ref.mav[0]) }} />
          <div className="mb-fill direct" style={{ width: pct(m.direct * k) }} />
          {m.indirect > 0 && (
            <div className="mb-fill indirect" style={{ left: `calc(${pct(m.direct * k)} + 2px)`, width: pct(m.indirect * 0.5 * k) }} />
          )}
          {ref.mev > 0 && <div className="mb-tick" style={{ left: pct(ref.mev) }} />}
          <div className="mb-tick mrv" style={{ left: pct(ref.mrv) }} />
        </div>
      )}
      <div className="mb-sub small">
        <span className="muted">
          {month ? tr('{0}× a sett.', '{0}× per wk', [fmt(m.freq)]) : m.sessions === 1 ? tr('1 seduta', '1 session') : tr('{0} sedute', '{0} sessions', [m.sessions])}
        </span>
        <span className={`gap-tag ${gapClass(m.avgGap)}`}>
          {m.avgGap == null ? tr('riposo –', 'rest –') : tr('riposo {0} g', 'rest {0} d', [fmt(m.avgGap)])}
        </span>
      </div>
      {selected && (
        <div className="mb-detail">
          <span>
            {tr('Dirette', 'Direct')} <b>{fmt(m.direct * k)}</b>
          </span>
          <span>
            {tr('Indirette', 'Indirect')} <b>{fmt(m.indirect * k)}</b> {tr('(contano ×0,5)', '(count ×0.5)')}
          </span>
          <span>
            {tr('Riposo più breve', 'Shortest rest')} <b>{m.minGap == null ? '–' : tr('{0} g', '{0} d', [m.minGap])}</b> <InfoBtn k="muscleRest" onInfo={onInfo} />
          </span>
          {ref && (
            <span className="muted">
              {tr('Riferimento: MEV', 'Reference: MEV')} {ref.mev} {tr('· MAV', '· MAV')} {ref.mav[0]}–{ref.mav[1]} {tr('· MRV', '· MRV')} {ref.mrv}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

export default function HistoryAnalysis({ history, programs, prog, setProg, go, bodyWeight, initial = {} }) {
  const [kind, setKind] = useState(initial.kind || 'week')
  const [offset, setOffset] = useState(initial.offset || 0)
  const [info, setInfo] = useState(null)
  const [selMuscle, setSelMuscle] = useState(null)
  const [allE1rm, setAllE1rm] = useState(false)

  const sessions = useMemo(() => (prog ? history.filter((w) => w.programName === prog) : history), [history, prog])
  const p = period(kind, offset)
  const month = kind === 'month'
  const r = recap(sessions, p)
  const eff = effortStats(r.workouts)
  const tr8 = useMemo(() => trends(sessions), [sessions])
  const rec = useMemo(() => recoveryStatus(history), [history])
  const open = (w) => go('workout', { workoutId: w.id, back: { name: 'history', tab: 'analysis', kind, offset } })
  const t = eff.tech
  const anyTech = t.supersets || t.dropSets || t.topSets

  return (
    <div className="analysis">
      {programs.length > 1 && (
        <div className="hist-chips">
          <button className={`hchip${!prog ? ' on' : ''}`} onClick={() => setProg(null)}>
            {tr('Tutti', 'All')}
          </button>
          {programs.map(([name]) => (
            <button key={name} className={`hchip${prog === name ? ' on' : ''}`} onClick={() => setProg(prog === name ? null : name)}>
              {name}
            </button>
          ))}
        </div>
      )}

      <div className="segmented small-seg">
        {[['week', tr('Settimana', 'Week')], ['month', tr('Mese', 'Month')]].map(([k, l]) => (
          <button key={k} className={kind === k ? 'on' : ''} onClick={() => (setKind(k), setOffset(0))}>{l}</button>
        ))}
      </div>
      <div className="period-nav">
        <button className="sq-btn" onClick={() => setOffset((o) => o + 1)} aria-label={tr('Periodo precedente', 'Previous period')}>
          <ChevronLeft size={20} strokeWidth={2.2} aria-hidden />
        </button>
        <span className="period-title">
          <strong>{offset === 0 ? (month ? tr('Questo mese', 'This month') : tr('Questa settimana', 'This week')) : periodLabel(p)}</strong>
          {offset === 0 && <span className="muted small">{periodLabel(p)}</span>}
        </span>
        <button className="sq-btn" onClick={() => setOffset((o) => Math.max(0, o - 1))} disabled={offset === 0} aria-label={tr('Periodo successivo', 'Next period')}>
          <ChevronRight size={20} strokeWidth={2.2} aria-hidden />
        </button>
      </div>

      <div className="kpis">
        <Kpi value={r.workouts.length} label={tr('allenamenti', 'workouts')} hint={month ? tr('{0} a settimana', '{0} per week', [fmt(r.workouts.length / r.weeks)]) : null} info="recapDays" onInfo={setInfo} />
        <Kpi value={fmt(r.totalSets)} label={tr('serie fatte', 'sets done')} hint={month ? tr('{0} a settimana', '{0} per week', [fmt(r.totalSets / r.weeks)]) : null} info="doneSets" onInfo={setInfo} />
        <Kpi value={r.restDays} label={tr('giorni di riposo', 'rest days')} hint={tr('su {0} giorni', 'out of {0} days', [r.elapsedDays])} info="recapDays" onInfo={setInfo} />
        <Kpi value={eff.avgRir != null ? fmt(eff.avgRir) : '—'} label={tr('RIR medio reale', 'actual average RIR')} hint={eff.avgRir == null ? tr('segna il RIR', 'log your RIR') : null} info="avgRir" onInfo={setInfo} />
        <Kpi value={eff.failureRate != null ? `${Math.round(eff.failureRate * 100)}%` : '—'} label={tr('a cedimento', 'to failure')} hint={tr('RIR 0', 'RIR 0')} info="failureRate" onInfo={setInfo} />
        <Kpi value={eff.withRir ? fmt(eff.nearFailure) : '—'} label={tr('serie efficaci', 'effective sets')} hint={tr('stima: RIR ≤ 2', 'estimate: RIR ≤ 2')} info="effectiveSets" onInfo={setInfo} />
      </div>

      <div className="card">
        <Title k="recapDays" onInfo={setInfo}>
          {tr('Giorni di allenamento', 'Training days')}
        </Title>
        {month ? <MonthGrid p={p} days={r.days} onOpen={open} /> : <WeekStrip from={p.from} days={r.days} onOpen={open} />}
        {!month && r.workouts.length > 0 && (
          <div className="wk-sessions">
            {r.workouts.map((w) => (
              <SessionRow key={w.id} w={w} onOpen={() => open(w)} />
            ))}
          </div>
        )}
      </div>

      {!month && offset === 0 && <RecoveryBars list={rec} onInfo={setInfo} />}

      <div className="card">
        <Title k="doneMuscleSets" onInfo={setInfo}>
          {month ? tr('Serie fatte per muscolo · media a settimana', 'Sets done per muscle · weekly average') : tr('Serie fatte per muscolo', 'Sets done per muscle')}
        </Title>
        {r.muscles.length === 0 ? (
          <p className="muted small">{tr('Nessun allenamento in questo periodo.', 'No workouts in this period.')}</p>
        ) : (
          <>
            <div className="legend small">
              <span><i className="lg direct" /> {tr('Dirette', 'Direct')}</span>
              <span><i className="lg indirect" /> {tr('Indirette ×0,5', 'Indirect ×0.5')}</span>
              <span><i className="lg band" /> {tr('Fascia MAV', 'MAV band')}</span>
              <button className="link-btn" onClick={() => setInfo('landmarks')}>
                {tr('Cosa sono MEV, MAV, MRV?', 'What are MEV, MAV, MRV?')}
              </button>
            </div>
            {r.muscles.map((m) => (
              <DoneMuscleBar
                key={m.id}
                m={m}
                row={r}
                month={month}
                onInfo={setInfo}
                selected={selMuscle === m.id}
                onSelect={() => setSelMuscle(selMuscle === m.id ? null : m.id)}
              />
            ))}
            <div className="mt-legend small muted">
              <span>{tr('Riposo tra sedute dello stesso muscolo:', 'Rest between sessions of the same muscle:')}</span>
              <span><i className="gap short" />{tr('meno di 2 g', 'under 2 d')}</span>
              <span><i className="gap good" />{tr('2–4 g', '2–4 d')}</span>
              <span><i className="gap long" />{tr('oltre 4 g', 'over 4 d')}</span>
            </div>
          </>
        )}
      </div>

      {eff.withRir > 0 && (
        <div className="card">
          <Title k="rirDist" onInfo={setInfo}>
            {tr('Distribuzione del RIR', 'RIR distribution')}
          </Title>
          <span className="muted small">{tr('Su {0} serie in cui hai segnato il RIR', 'Out of {0} sets where you logged RIR', [eff.withRir])}</span>
          <div className="rir-stack">
            {eff.rirDist.filter((o) => o.n > 0).map((o) => (
              <div key={o.v} style={{ flex: o.n, background: o.color }} title={`${o.text}: ${o.n}`} />
            ))}
          </div>
          <div className="rir-legend">
            {eff.rirDist.map((o) => (
              <span key={o.v}>
                <i style={{ background: o.color }} /> {tr('RIR', 'RIR')} {o.label} <b>{Math.round((o.n / eff.withRir) * 100)}%</b>
              </span>
            ))}
          </div>
        </div>
      )}

      {anyTech > 0 && (
        <div className="card">
          <Title k="techniques" onInfo={setInfo}>
            {tr('Tecniche fatte', 'Techniques done')}
          </Title>
          <div className="tech-grid">
            {t.supersets > 0 && (
              <div>
                <b>{t.supersets}</b>
                <span>{tr('superset', 'supersets')}</span>
              </div>
            )}
            {t.dropSets > 0 && (
              <div>
                <b>{t.dropSets}</b>
                <span>{tr('drop set', 'drop sets')}</span>
                <span className="muted small">{tr('{0} drop = +{1} serie', '{0} drops = +{1} sets', [t.drops, fmt(t.drops * DROP_SET_WEIGHT)])}</span>
              </div>
            )}
            {t.topSets > 0 && (
              <div>
                <b>{t.topSets} + {t.backoffSets}</b>
                <span>{tr('top + backoff', 'top + backoff')}</span>
              </div>
            )}
          </div>
        </div>
      )}

      <h2 className="section-title">{tr('Andamento · ultime 8 settimane', 'Trend · last 8 weeks')}</h2>
      <div className="card">
        <Title k="tonnage" onInfo={setInfo}>
          {tr('Volume settimana per settimana', 'Volume week by week')}
        </Title>
        <span className="muted small">{tr('Tonnellaggio (peso × reps) o serie fatte. Tocca una barra.', 'Tonnage (weight × reps) or sets done. Tap a bar.')}</span>
        <WeeklyBars weekly={tr8.weekly} />
      </div>

      <div className="card">
        <Title k="e1rm" onInfo={setInfo}>
          {tr('Forza stimata (e1RM)', 'Estimated strength (e1RM)')}
        </Title>
        {bodyWeight ? (
          <button className="link-btn" style={{ alignSelf: 'flex-start' }} onClick={() => setInfo('relStrength')}>
            {tr('Forza relativa al peso corporeo ({0}): cos\'è?', 'Strength relative to body weight ({0}): what is it?', [`${showW(bodyWeight, 1)} ${wUnit()}`])}
          </button>
        ) : (
          <span className="muted small">{tr('Inserisci il peso nel Profilo per vedere la forza relativa.', 'Enter your weight in Profile to see relative strength.')}</span>
        )}
        <span className="muted small">{tr('Formula di Epley sulla serie migliore di ogni seduta, solo serie fino a 12 reps.', 'Epley formula on the best set of each session, only sets up to 12 reps.')}</span>
        {tr8.e1rm.length === 0 && <p className="muted small">{tr('Inserisci peso e reps per vedere la progressione.', 'Enter weight and reps to see the progression.')}</p>}
        {(allE1rm ? tr8.e1rm : tr8.e1rm.slice(0, 6)).map(({ name, pts }) => {
          const lastV = pts[pts.length - 1].v
          const diff = pts.length > 1 ? (lastV / pts[0].v - 1) * 100 : null
          return (
            <div key={name} className="e1rm-row">
              <div className="e1rm-info">
                <span className="ellipsis">{name}</span>
                <span className="muted small">
                  {pts.length} {tr('sedute', 'sessions')}
                  {diff != null && (
                    <span className={diff >= 0 ? 'up' : 'down'}> · {diff >= 0 ? '▲' : '▼'} {fmt(Math.abs(diff))}%</span>
                  )}
                </span>
              </div>
              <Sparkline pts={pts} />
              <div className="e1rm-vals">
                <b className="e1rm-val">{showW(lastV, 1)} {wUnit()}</b>
                {bodyWeight && <span className="muted small">{fmt(lastV / bodyWeight)}{tr('× peso', '× body weight')}</span>}
              </div>
            </div>
          )
        })}
        {tr8.e1rm.length > 6 && (
          <button className="link-btn" style={{ alignSelf: 'flex-start' }} onClick={() => setAllE1rm(!allE1rm)}>
            {allE1rm ? tr('Mostra meno', 'Show less') : tr('Mostra tutti ({0})', 'Show all ({0})', [tr8.e1rm.length])}
          </button>
        )}
      </div>

      {info && <InfoSheet k={info} onClose={() => setInfo(null)} />}
    </div>
  )
}
