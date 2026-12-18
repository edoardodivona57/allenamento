import { tr, locale } from '../i18n.js'
import { useState } from 'react'
import { ChevronLeft, ChevronRight, Check } from 'lucide-react'
import { SubHeader } from '../components.jsx'
import { muscleById } from '../exercises.js'
import { InfoSheet, InfoBtn, Kpi } from './Analysis.jsx'
import {
  period, periodLabel, recap, recoveryStatus, mainMuscles, dayKey, addDays, weekdayIndex, dayStart,
  WEEKDAYS, WEEKDAYS_LONG,
} from '../recap.js'

const mLabel = (id) => muscleById[id]?.label || id
const num = (x, d = 1) => (Math.round(x * 10 ** d) / 10 ** d).toLocaleString(locale())
const hoursText = (h) => (h < 24 ? `${h} h` : `${Math.floor(h / 24)} g ${h % 24 ? `${h % 24} h` : ''}`.trim())

// Etichetta corta di una seduta: nome del giorno della scheda
const sessionLabel = (w) => w.dayName || tr('Allenamento', 'Workout')

// ---------- Striscia dei 7 giorni (usata sia nella card sia nel recap) ----------

function WeekStrip({ from, days, onOpen, now = new Date() }) {
  const today = dayKey(now)
  return (
    <div className="wk-strip">
      {Array.from({ length: 7 }, (_, i) => {
        const d = addDays(from, i)
        const k = dayKey(d)
        const on = !!days[k]
        const future = dayStart(d) > dayStart(now)
        return (
          <button
            key={i}
            className={`wk-day ${on ? 'on' : ''} ${k === today ? 'today' : ''} ${future ? 'future' : ''}`}
            disabled={!on}
            onClick={(e) => (e.stopPropagation(), onOpen(days[k][0]))}
            aria-label={on ? tr('Apri {0}', 'Open {0}', [days[k][0].dayName]) : undefined}
          >
            <span className="wk-name">{WEEKDAYS[i]}</span>
            <span className="wk-dot">{on ? <Check size={15} strokeWidth={3} aria-hidden /> : d.getDate()}</span>
          </button>
        )
      })}
    </div>
  )
}

function SessionRow({ w, onOpen }) {
  const t = new Date(w.startedAt)
  const mm = mainMuscles(w)
  return (
    <button className="wk-session" onClick={onOpen}>
      <span className="wk-date">
        <b>{WEEKDAYS_LONG[weekdayIndex(t)]}</b>
        <span>{t.getDate()}</span>
      </span>
      <span className="wk-what">
        <strong className="ellipsis">{sessionLabel(w)}</strong>
        <span className="muted small ellipsis">{mm.map(mLabel).join(' · ') || tr('Nessun muscolo associato', 'No muscles assigned')}</span>
      </span>
      <ChevronRight size={18} className="muted" aria-hidden />
    </button>
  )
}

// ---------- Card nella schermata Allenati ----------

export function WeekCard({ history, go }) {
  const p = period('week')
  const r = recap(history, p)
  const open = (w) => go('workout', { workoutId: w.id, back: { name: 'train' } })
  return (
    <div className="card wk-card" role="button" tabIndex={0} onClick={() => go('recap')}>
      <div className="wk-head">
        <span className="eyebrow">{tr('Questa settimana', 'This week')}</span>
        <span className="wk-link">
          {r.workouts.length} {r.workouts.length === 1 ? tr('allenamento', 'workout') : tr('allenamenti', 'workouts')}
          <ChevronRight size={16} strokeWidth={2.4} aria-hidden />
        </span>
      </div>
      <WeekStrip from={p.from} days={r.days} onOpen={open} />
    </div>
  )
}

// ---------- Calendario del mese ----------

function MonthGrid({ p, days, onOpen }) {
  const lead = weekdayIndex(p.from)
  const n = Math.round((p.to - p.from) / 86400000)
  const today = dayKey(new Date())
  return (
    <div className="mo-grid">
      {WEEKDAYS.map((d, i) => <span key={`h${i}`} className="mo-h">{d}</span>)}
      {Array.from({ length: lead }, (_, i) => <span key={`e${i}`} />)}
      {Array.from({ length: n }, (_, i) => {
        const d = addDays(p.from, i)
        const k = dayKey(d)
        const ws = days[k]
        return (
          <button
            key={k}
            className={`mo-day ${ws ? 'on' : ''} ${k === today ? 'today' : ''} ${d > new Date() ? 'future' : ''}`}
            disabled={!ws}
            onClick={() => onOpen(ws[0])}
          >
            {d.getDate()}
            {ws && <small className="ellipsis">{ws.map(sessionLabel).join(', ')}</small>}
          </button>
        )
      })}
    </div>
  )
}

// ---------- Schermata Recap ----------

function RecoveryBars({ list, onInfo }) {
  return (
    <div className="card">
      <div className="card-title">
        <strong>{tr('Stato di recupero', 'Recovery status')}</strong>
        <InfoBtn k="recoveryNow" onInfo={onInfo} />
      </div>
      {list.length === 0 ? (
        <p className="muted small">{tr('Nessun muscolo allenato negli ultimi 7 giorni.', 'No muscles trained in the last 7 days.')}</p>
      ) : (
        <div className="rec-list">
          {list.map((m) => (
            <div key={m.id} className={`rec-row ${m.pct >= 1 ? 'ok' : ''}`}>
              <div className="rec-top">
                <span>{mLabel(m.id)}</span>
                <span className="rec-val">{m.pct >= 1 ? tr('Recuperato', 'Recovered') : tr('ancora ~{0}', '~{0} to go', [hoursText(m.left)])}</span>
              </div>
              <div className="rec-bar"><span style={{ width: `${Math.max(4, m.pct * 100)}%` }} /></div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

const gapClass = (g) => (g == null ? '' : g < 2 ? 'short' : g > 4 ? 'long' : 'good')

function MuscleTable({ r, month, onInfo }) {
  return (
    <div className="card">
      <div className="card-title">
        <strong>{tr('Recupero tra le sedute', 'Rest between sessions')}</strong>
        <InfoBtn k="muscleRest" onInfo={onInfo} />
      </div>
      {month && r.muscles.length > 0 && <p className="muted small">{tr('Serie e volte sono medie a settimana.', 'Sets and times are weekly averages.')}</p>}
      {r.muscles.length === 0 ? (
        <p className="muted small">{tr('Nessun allenamento in questo periodo.', 'No workouts in this period.')}</p>
      ) : (
        <div className="mt">
          <div className="mt-row mt-head">
            <span>{tr('Muscolo', 'Muscle')}</span>
            <span>{tr('Serie', 'Sets')}</span>
            <span>{tr('Volte', 'Times')}</span>
            <span>{tr('Riposo', 'Rest')}</span>
          </div>
          {r.muscles.map((m) => (
            <div key={m.id} className="mt-row">
              <span className="ellipsis">{mLabel(m.id)}</span>
              <span className="mt-num">{num(month ? m.perWeek : m.stim)}</span>
              <span className="mt-num">{month ? num(m.freq) : m.sessions}</span>
              <span className={`mt-num gap ${gapClass(m.avgGap)}`}>{m.avgGap == null ? '–' : `${num(m.avgGap)} g`}</span>
            </div>
          ))}
          <div className="mt-legend small muted">
            <span><i className="gap short" />{tr('meno di 2 g', 'under 2 d')}</span>
            <span><i className="gap good" />{tr('2–4 g', '2–4 d')}</span>
            <span><i className="gap long" />{tr('oltre 4 g', 'over 4 d')}</span>
          </div>
        </div>
      )}
    </div>
  )
}

export default function Recap({ data, go, initial = {} }) {
  const [kind, setKind] = useState(initial.kind || 'week')
  const [offset, setOffset] = useState(initial.offset || 0)
  const open = (w) => go('workout', { workoutId: w.id, back: { name: 'recap', kind, offset } })
  const [info, setInfo] = useState(null)
  const p = period(kind, offset)
  const r = recap(data.history, p)
  const month = kind === 'month'
  const rec = recoveryStatus(data.history)

  return (
    <>
      <SubHeader title={tr("Recap", 'Recap')} onBack={() => go('train')} />
      <div className="segmented">
        {[['week', tr('Settimana', 'Week')], ['month', tr('Mese', 'Month')]].map(([k, l]) => (
          <button key={k} className={kind === k ? 'on' : ''} onClick={() => (setKind(k), setOffset(0))}>{l}</button>
        ))}
      </div>
      <div className="period-nav">
        <button className="sq-btn" onClick={() => setOffset((o) => o + 1)} aria-label={tr("Periodo precedente", 'Previous period')}>
          <ChevronLeft size={20} strokeWidth={2.2} aria-hidden />
        </button>
        <strong>{offset === 0 ? (month ? tr('Questo mese', 'This month') : tr('Questa settimana', 'This week')) : periodLabel(p)}</strong>
        <button className="sq-btn" onClick={() => setOffset((o) => Math.max(0, o - 1))} disabled={offset === 0} aria-label={tr("Periodo successivo", 'Next period')}>
          <ChevronRight size={20} strokeWidth={2.2} aria-hidden />
        </button>
      </div>
      {offset === 0 && <p className="muted small center-text">{periodLabel(p)}</p>}

      <div className="kpis">
        <Kpi value={r.workouts.length} label={tr("Allenamenti", 'Workouts')} hint={month ? tr('{0} a settimana', '{0} per week', [num(r.workouts.length / r.weeks)]) : null} info="recapDays" onInfo={setInfo} />
        <Kpi value={num(r.totalSets, 0)} label={month ? tr('Serie totali', 'Total sets') : tr('Serie', 'Sets')} hint={month ? tr('{0} a settimana', '{0} per week', [num(r.totalSets / r.weeks, 0)]) : null} info="muscleRest" onInfo={setInfo} />
        <Kpi value={r.restDays} label={tr("Giorni di riposo", 'Rest days')} hint={tr('su {0} giorni', 'out of {0} days', [r.elapsedDays])} info="recapDays" onInfo={setInfo} />
      </div>

      <div className="card">
        <div className="card-title">
          <strong>{tr('Giorni di allenamento', 'Training days')}</strong>
          <InfoBtn k="recapDays" onInfo={setInfo} />
        </div>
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
      <MuscleTable r={r} month={month} onInfo={setInfo} />

      {info && <InfoSheet k={info} onClose={() => setInfo(null)} />}
    </>
  )
}
