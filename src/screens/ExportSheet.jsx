import { tr, fmtDate } from '../i18n.js'
import { useMemo, useState } from 'react'
import { X, Timer, TrendingUp, Ruler, List, ClipboardList, Download, Share, FileText } from 'lucide-react'
import { presetRange, sessionsIn, buildReport } from '../report.js'
import { addDays, dayStart } from '../recap.js'

// Storico › Esporta in PDF: periodo, programma e sezioni del report
const PRESETS = () => [
  ['week', tr('Ultima settimana', 'Last week')],
  ['month', tr('Ultimo mese', 'Last month')],
  ['3m', tr('3 mesi', '3 months')],
  ['all', tr("Dall'inizio", 'From the start')],
  ['custom', tr('Personalizzato', 'Custom')],
]
const SECTIONS = () => [
  ['time', Timer, tr('Tempi e recupero', 'Time and rest'), tr('Tempo in palestra, durata, pause tra le serie', 'Time in the gym, duration, rest between sets'), true],
  ['loads', TrendingUp, tr('Carichi per esercizio', 'Loads by exercise'), tr('Andamento dei pesi e forza stimata', 'Weight trends and estimated strength'), true],
  ['body', Ruler, tr('Misure corporee', 'Body measurements'), tr('Peso, circonferenze, BMI e FFMI', 'Weight, circumferences, BMI and FFMI'), true],
  ['diary', List, tr('Diario delle sedute', 'Session log'), tr('Ogni seduta con serie, pesi e note', 'Every session with sets, weights and notes'), false],
  ['program', ClipboardList, tr('Scheda del programma', 'Program'), tr('Giorni ed esercizi previsti', 'Planned days and exercises'), false],
]
const iso = (d) => {
  const x = new Date(d)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}
const parse = (s) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export default function ExportSheet({ data, programs, initialProg, onClose }) {
  const [preset, setPreset] = useState('3m')
  const [custom, setCustom] = useState(() => {
    const r = presetRange('3m', data.history)
    return { from: iso(r.from), to: iso(addDays(r.to, -1)) }
  })
  const [prog, setProg] = useState(initialProg || null)
  const [on, setOn] = useState(() => Object.fromEntries(SECTIONS().map(([id, , , , def]) => [id, def])))
  const [state, setState] = useState({ s: 'idle' }) // idle | making | ready | error
  const sections = SECTIONS()

  const range = useMemo(() => {
    if (preset !== 'custom') return presetRange(preset, data.history)
    const a = parse(custom.from)
    const b = parse(custom.to)
    return a <= b ? { from: dayStart(a), to: addDays(dayStart(b), 1) } : { from: dayStart(b), to: addDays(dayStart(a), 1) }
  }, [preset, custom, data.history])
  const count = sessionsIn(data.history, range, prog).length
  const any = Object.values(on).some(Boolean)
  const noBody = !(data.measurements || []).some((m) => m.date && new Date(m.date) < range.to)

  const pickPreset = (id) => {
    setPreset(id)
    setState({ s: 'idle' })
    if (id !== 'custom') {
      const r = presetRange(id, data.history)
      setCustom({ from: iso(r.from), to: iso(addDays(r.to, -1)) })
    }
  }

  const make = async () => {
    setState({ s: 'making' })
    try {
      const { makeReportPdf } = await import('../pdfReport.js')
      const rep = buildReport(data, { ...range, prog })
      const file = await makeReportPdf(data, rep, on)
      if (!file) return setState({ s: 'idle' })
      setState({ s: 'ready', file, url: URL.createObjectURL(file) })
    } catch (e) {
      console.error(e)
      setState({ s: 'error' })
    }
  }
  const canShare = state.file && navigator.canShare?.({ files: [state.file] })
  const share = async () => {
    try {
      await navigator.share({ files: [state.file], title: tr('Report Gym Bro', 'Gym Bro report') })
    } catch {
      /* annullato */
    }
  }
  const download = () => {
    const a = document.createElement('a')
    a.href = state.url
    a.download = state.file.name
    document.body.appendChild(a)
    a.click()
    a.remove()
  }
  const dateLabel = (d) => fmtDate(d, { day: 'numeric', month: 'short', year: 'numeric' })

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet export-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        <div className="sheet-head">
          <h2>{tr('Esporta in PDF', 'Export to PDF')}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={tr('Chiudi', 'Close')}>
            <X size={20} strokeWidth={2.2} aria-hidden />
          </button>
        </div>
        <p className="muted small ex-sub">{tr('Un report da salvare, stampare o mandare al tuo allenatore.', 'A report to save, print or send to your coach.')}</p>

        <div className="ex-block">
          <div className="eyebrow">{tr('Periodo', 'Period')}</div>
          <div className="ex-chips">
            {PRESETS().map(([id, label]) => (
              <button key={id} className={`hchip${preset === id ? ' on' : ''}`} onClick={() => pickPreset(id)}>
                {label}
              </button>
            ))}
          </div>
          <div className="ex-dates">
            <label className={`ex-date${preset === 'custom' ? ' edit' : ''}`}>
              <small>{tr('Dal', 'From')}</small>
              {preset === 'custom' ? (
                <input type="date" value={custom.from} max={custom.to} onChange={(e) => e.target.value && (setCustom((c) => ({ ...c, from: e.target.value })), setState({ s: 'idle' }))} />
              ) : (
                <b>{dateLabel(range.from)}</b>
              )}
            </label>
            <label className={`ex-date${preset === 'custom' ? ' edit' : ''}`}>
              <small>{tr('Al', 'To')}</small>
              {preset === 'custom' ? (
                <input type="date" value={custom.to} min={custom.from} onChange={(e) => e.target.value && (setCustom((c) => ({ ...c, to: e.target.value })), setState({ s: 'idle' }))} />
              ) : (
                <b>{dateLabel(addDays(range.to, -1))}</b>
              )}
            </label>
          </div>
        </div>

        {programs.length > 1 && (
          <div className="ex-block">
            <div className="eyebrow">{tr('Programma', 'Program')}</div>
            <div className="ex-chips">
              <button className={`hchip${!prog ? ' on' : ''}`} onClick={() => (setProg(null), setState({ s: 'idle' }))}>
                {tr('Tutti', 'All')}
              </button>
              {programs.map(([p]) => (
                <button key={p} className={`hchip${prog === p ? ' on' : ''}`} onClick={() => (setProg(p), setState({ s: 'idle' }))}>
                  {p}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="ex-block">
          <div className="eyebrow">{tr('Contenuto', 'Content')}</div>
          <div className="ex-list">
            {sections.map(([id, Icon, title, sub]) => (
              <button key={id} className="ex-row" role="switch" aria-checked={on[id]} onClick={() => (setOn((o) => ({ ...o, [id]: !o[id] })), setState({ s: 'idle' }))}>
                <span className="ex-ic"><Icon size={18} strokeWidth={2} aria-hidden /></span>
                <span className="ex-txt">
                  <b>{title}</b>
                  <small>{id === 'body' && noBody ? tr('Nessuna misura registrata nel Profilo', 'No measurements in your Profile') : sub}</small>
                </span>
                <span className={`switch ${on[id] ? 'on' : ''}`}><span /></span>
              </button>
            ))}
          </div>
        </div>

        {state.s === 'ready' ? (
          <div className="ex-ready" ref={(el) => el?.scrollIntoView({ behavior: 'smooth', block: 'end' })}>
            <div className="ex-file">
              <FileText size={20} strokeWidth={2} aria-hidden />
              <span>
                <b>{tr('PDF pronto', 'PDF ready')}</b>
                <small>{state.file.name}</small>
              </span>
            </div>
            <div className="sheet-actions">
              {canShare && (
                <button className="btn primary" onClick={share}>
                  <Share size={18} strokeWidth={2.2} aria-hidden /> {tr('Condividi o salva', 'Share or save')}
                </button>
              )}
              <button className={`btn${canShare ? '' : ' primary'}`} onClick={download}>
                <Download size={18} strokeWidth={2.2} aria-hidden /> {tr('Scarica', 'Download')}
              </button>
            </div>
          </div>
        ) : (
          <div className="ex-go">
            <button className="btn primary" disabled={!any || !count || state.s === 'making'} onClick={make}>
              <Download size={18} strokeWidth={2.2} aria-hidden /> {state.s === 'making' ? tr('Creo il PDF…', 'Creating PDF…') : tr('Crea PDF', 'Create PDF')}
            </button>
            <p className="muted small ex-foot">
              {state.s === 'error'
                ? tr('Non sono riuscito a creare il PDF. Riprova.', "Couldn't create the PDF. Try again.")
                : !count
                  ? tr('Nessun allenamento nel periodo scelto.', 'No workouts in the chosen period.')
                  : count === 1
                    ? tr('1 seduta nel periodo', '1 session in the period')
                    : tr('{0} sedute nel periodo', '{0} sessions in the period', [count])}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
