import { tr } from '../i18n.js'
import { ArrowLeftRight, ClipboardList, Download, Plus } from 'lucide-react'
import { useState } from 'react'
import { uid } from '../store.js'
import { ConfirmSheet, SwipeRow } from '../swipe.jsx'

export default function Programs({ data, setData, go, onImport }) {
  const [asking, setAsking] = useState(null) // programma da eliminare
  const create = () => {
    const program = { id: uid(), name: tr('Nuovo programma', 'New program'), days: [{ id: uid(), name: tr('Giorno A', 'Day A'), exercises: [] }] }
    setData((d) => ({ ...d, programs: [...d.programs, program] }))
    go('program', { programId: program.id })
  }

  const duplicate = (p) => {
    const copy = {
      ...p,
      id: uid(),
      name: tr('{0} (copia)', '{0} (copy)', [p.name]),
      days: p.days.map((day) => ({ ...day, id: uid(), exercises: day.exercises.map((e) => ({ ...e, id: uid() })) })),
    }
    setData((d) => ({ ...d, programs: [...d.programs, copy] }))
  }

  const sessions = (p) => data.history.filter((w) => w.programId === p.id).length

  return (
    <>
      <header className="page-header stacked">
        <h1>{tr('Programmi', 'Programs')}</h1>
        <div className="muted sub">{tr('Crea e modifica le tue schede', 'Create and edit your programs')}</div>
      </header>
      <div className="page-actions">
        <button className="btn primary small" onClick={create}>
          <Plus size={16} strokeWidth={2.4} aria-hidden /> {tr('Nuovo', 'New')}
        </button>
        <button className="btn small" onClick={onImport}>
          <Download size={16} strokeWidth={2.2} aria-hidden /> {tr('Importa', 'Import')}
        </button>
        {data.programs.length >= 2 && (
          <button className="btn small" onClick={() => go('compare')}>
            <ArrowLeftRight size={16} strokeWidth={2.2} aria-hidden /> {tr('Confronta', 'Compare')}
          </button>
        )}
      </div>

      {data.programs.length === 0 && (
        <div className="empty">
          <div className="big-emoji"><ClipboardList size={44} strokeWidth={2.2} aria-hidden /></div>
          <p className="muted">{tr('Nessun programma ancora. Creane uno per iniziare.', 'No programs yet. Create one to get started.')}</p>
          <button className="btn primary" onClick={create}>
            {tr('Crea programma', 'Create program')}
          </button>
        </div>
      )}

      <div className="list">
        {data.programs.map((p) => {
          const exCount = p.days.reduce((n, d) => n + d.exercises.length, 0)
          return (
            <SwipeRow
              key={p.id}
              className="card-radius"
              onDelete={() => setAsking(p)}
            >
            <div className="card program-card">
              <div className="stripe" />
              <button className="card-main" onClick={() => go('program', { programId: p.id })}>
                <div className="card-top">
                  <h3 style={{ paddingRight: 44 }}>{p.name}</h3>
                </div>
                <div className="stats">
                  <div className="stat">
                    <b>{p.days.length}</b>
                    <span>{tr('giorni', 'days')}</span>
                  </div>
                  <div className="stat">
                    <b>{exCount}</b>
                    <span>{tr('esercizi', 'exercises')}</span>
                  </div>
                  <div className="stat">
                    <b>{sessions(p)}</b>
                    <span>{tr('sessioni', 'sessions')}</span>
                  </div>
                </div>
                <div className="chips">
                  {p.days.map((d) => (
                    <span key={d.id} className="chip">
                      {d.name}
                    </span>
                  ))}
                </div>
              </button>
              <button
                className="icon-btn"
                style={{ position: 'absolute', right: 14, top: 19 }}
                title={tr("Duplica", 'Duplicate')}
                onClick={() => duplicate(p)}
              >
                ⧉
              </button>
            </div>
            </SwipeRow>
          )
        })}
      </div>
      {data.programs.length > 0 && <p className="drag-hint">{tr('Scorri un programma a sinistra per eliminarlo', 'Swipe a program left to delete it')}</p>}

      {asking && (
        <ConfirmSheet
          title={tr('Eliminare "{0}"?', 'Delete "{0}"?', [asking.name || tr('Programma', 'Program')])}
          message={`Il programma viene tolto dall'elenco.${
            sessions(asking) === 1 ? tr(' La sua sessione resta nello storico.', ' Its session stays in your history.') : sessions(asking) > 1 ? tr(' Le sue {0} sessioni restano nello storico.', ' Its {0} sessions stay in your history.', [sessions(asking)]) : ''
          }`}
          onConfirm={() => setData((d) => ({ ...d, programs: d.programs.filter((x) => x.id !== asking.id) }))}
          onClose={() => setAsking(null)}
        />
      )}
    </>
  )
}
