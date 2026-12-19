import { tr, fmtDate } from '../i18n.js'
import { useMemo, useState } from 'react'
import { ChartLine, ChevronDown, Search, X, Dumbbell, FileDown } from 'lucide-react'
import { formatWorkoutDuration } from '../store.js'
import { exName } from '../exercises.js'
import { BackupReminder } from '../components.jsx'
import HistoryAnalysis from './HistoryAnalysis.jsx'
import ExportSheet from './ExportSheet.jsx'

const monthKey = (iso) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

export default function History({ data, setData, go, initial = {} }) {
  const [tab, setTab] = useState(initial.tab === 'analysis' ? 'analysis' : 'list')
  const [prog, setProg] = useState(initial.prog || null) // nome programma filtrato
  const [day, setDay] = useState(null) // nome giorno filtrato
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  // mesi aperti a mano (il mese più recente è aperto da solo)
  const [open, setOpen] = useState({})
  const [exporting, setExporting] = useState(false)

  const history = data.history
  const programs = useMemo(() => {
    const m = new Map()
    for (const w of history) m.set(w.programName, (m.get(w.programName) || 0) + 1)
    return [...m.entries()]
  }, [history])
  // giorni del programma scelto (o dell'unico programma)
  const dayProg = prog || (programs.length === 1 ? programs[0][0] : null)
  const days = useMemo(() => {
    if (!dayProg) return []
    const m = new Map()
    for (const w of history) if (w.programName === dayProg) m.set(w.dayName, (m.get(w.dayName) || 0) + 1)
    return [...m.entries()]
  }, [history, dayProg])

  const q = norm(query.trim())
  const filtered = history.filter(
    (w) =>
      (!prog || w.programName === prog) &&
      (!day || w.dayName === day) &&
      (!q || w.exercises.some((e) => norm(exName(e.name)).includes(q) || norm(e.name).includes(q)))
  )
  const filtering = !!(prog || day || q)

  const groups = []
  for (const w of filtered) {
    const k = monthKey(w.startedAt)
    let g = groups[groups.length - 1]
    if (!g || g.key !== k) groups.push((g = { key: k, items: [] }))
    g.items.push(w)
  }
  const isOpen = (g, i) => (q ? true : open[g.key] ?? i === 0)

  const pickProg = (p) => {
    setProg(prog === p ? null : p)
    setDay(null)
  }

  return (
    <>
      <header className="page-header hist-header">
        <h1>{tr('Storico', 'History')}</h1>
        {history.length > 0 && (
          <span className="hist-actions">
        <button className="sq-btn" onClick={() => setExporting(true)} aria-label={tr('Esporta in PDF', 'Export to PDF')}>
          <FileDown size={20} strokeWidth={2.2} aria-hidden />
        </button>
        {tab === 'list' && (
          <button
            className={`sq-btn${searching || q ? ' on' : ''}`}
            onClick={() => (searching ? (setSearching(false), setQuery('')) : setSearching(true))}
            aria-label={tr('Cerca esercizio', 'Search exercise')}
          >
            <Search size={20} strokeWidth={2.2} aria-hidden />
          </button>
        )}
          </span>
        )}
      </header>

      {exporting && <ExportSheet data={data} programs={programs} initialProg={prog} onClose={() => setExporting(false)} />}

      <BackupReminder data={data} setData={setData} />

      {history.length > 0 && (
        <div className="segmented">
          <button className={tab === 'list' ? 'on' : ''} onClick={() => setTab('list')}>
            {tr('Allenamenti', 'Workouts')}
          </button>
          <button className={tab === 'analysis' ? 'on' : ''} onClick={() => setTab('analysis')}>
            {tr('Analisi', 'Analysis')}
          </button>
        </div>
      )}

      {tab === 'analysis' && history.length > 0 && (
        <HistoryAnalysis
          history={history}
          programs={programs}
          prog={prog}
          setProg={(p) => (setProg(p), setDay(null))}
          go={go}
          initial={initial}
          bodyWeight={(() => {
            const m = [...(data.measurements || [])].sort((a, b) => (a.date < b.date ? 1 : -1)).find((x) => Number(x.weight) > 0)
            return m ? Number(m.weight) : null
          })()}
        />
      )}

      {tab === 'list' && (<>

      {history.length === 0 && (
        <div className="empty-state">
          <span className="empty-ic"><ChartLine size={26} strokeWidth={1.8} aria-hidden /></span>
          <strong>{tr('Nessuna sessione registrata', 'No sessions recorded')}</strong>
          <p className="muted small">{tr('Le sessioni completate compariranno qui, con serie, durata e valutazioni.', 'Completed sessions will appear here, with sets, duration and ratings.')}</p>
        </div>
      )}

      {history.length > 0 && (
        <div className="hist-filters">
          {searching && (
            <label className="hist-search">
              <Search size={17} strokeWidth={2.2} aria-hidden />
              <input
                autoFocus
                value={query}
                placeholder={tr('Cerca un esercizio', 'Search an exercise')}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button onClick={() => setQuery('')} aria-label={tr('Cancella', 'Clear')}>
                  <X size={16} strokeWidth={2.4} aria-hidden />
                </button>
              )}
            </label>
          )}
          {programs.length > 1 && (
            <div className="hist-chips">
              <button className={`hchip${!prog ? ' on' : ''}`} onClick={() => pickProg(null)}>
                {tr('Tutti', 'All')} <i>{history.length}</i>
              </button>
              {programs.map(([p, n]) => (
                <button key={p} className={`hchip${prog === p ? ' on' : ''}`} onClick={() => pickProg(p)}>
                  {p} <i>{n}</i>
                </button>
              ))}
            </div>
          )}
          {days.length > 1 && (
            <div className="hist-chips">
              {days.map(([d, n]) => (
                <button key={d} className={`hchip small${day === d ? ' on' : ''}`} onClick={() => setDay(day === d ? null : d)}>
                  {d} <i>{n}</i>
                </button>
              ))}
            </div>
          )}
          {filtering && (
            <div className="hist-result muted small">
              {filtered.length === 1
                ? tr('1 allenamento trovato', '1 workout found')
                : tr('{0} allenamenti trovati', '{0} workouts found', [filtered.length])}
              <button className="link-btn" onClick={() => { setProg(null); setDay(null); setQuery('') }}>
                {tr('Azzera filtri', 'Clear filters')}
              </button>
            </div>
          )}
        </div>
      )}

      {filtering && filtered.length === 0 && (
        <p className="muted small hist-none">{tr('Nessun allenamento con questi filtri.', 'No workouts match these filters.')}</p>
      )}

      <div className="hist-months">
        {groups.map((g, i) => {
          const op = isOpen(g, i)
          const sets = g.items.reduce((n, w) => n + w.exercises.reduce((m, e) => m + e.setsLog.filter((s) => s.done).length, 0), 0)
          const label = fmtDate(g.items[0].startedAt, { month: 'long', year: 'numeric' })
          return (
            <section key={g.key} className={`hist-month${op ? ' open' : ''}`}>
              <button
                className="hist-month-head"
                onClick={() => !q && setOpen((o) => ({ ...o, [g.key]: !op }))}
                aria-expanded={op}
              >
                <span>
                  <strong>{label.charAt(0).toUpperCase() + label.slice(1)}</strong>
                  <span className="muted small">
                    {g.items.length === 1 ? tr('1 allenamento', '1 workout') : tr('{0} allenamenti', '{0} workouts', [g.items.length])}
                    {' · '}
                    {tr('{0} serie', '{0} sets', [sets])}
                  </span>
                </span>
                {!q && <ChevronDown className="hist-chev" size={20} strokeWidth={2.2} aria-hidden />}
              </button>
              {op && (
                <div className="hist-list">
                  {g.items.map((w) => {
                    const done = w.exercises.reduce((n, e) => n + e.setsLog.filter((s) => s.done).length, 0)
                    const exN = w.exercises.length
                    const match = q ? w.exercises.find((e) => norm(exName(e.name)).includes(q) || norm(e.name).includes(q)) : null
                    return (
                      <button key={w.id} className="hist-row" onClick={() => go('workout', { workoutId: w.id })}>
                        <span className="hist-date">
                          <b>{new Date(w.startedAt).getDate()}</b>
                          <span>{fmtDate(w.startedAt, { weekday: 'short' }).replace('.', '')}</span>
                        </span>
                        <span className="hist-body">
                          <strong>{w.dayName}</strong>
                          <span className="muted small">
                            {!prog && programs.length > 1 && <>{w.programName} · </>}
                            {tr('{0} serie', '{0} sets', [done])} · {formatWorkoutDuration(w, w.finishedAt)}
                            {prog || programs.length === 1 ? <> · {exN === 1 ? tr('1 esercizio', '1 exercise') : tr('{0} esercizi', '{0} exercises', [exN])}</> : null}
                          </span>
                          {match && (
                            <span className="hist-match small">
                              <Dumbbell size={13} strokeWidth={2.2} aria-hidden /> {exName(match.name)}
                            </span>
                          )}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </section>
          )
        })}
      </div>
      </>)}
    </>
  )
}
