import { ArrowLeftRight, ClipboardList, Download, Plus } from 'lucide-react'
import { useState } from 'react'
import { uid } from '../store.js'
import { ConfirmSheet, SwipeRow } from '../swipe.jsx'

export default function Programs({ data, setData, go, onImport }) {
  const [asking, setAsking] = useState(null) // programma da eliminare
  const create = () => {
    const program = { id: uid(), name: 'Nuovo programma', days: [{ id: uid(), name: 'Giorno A', exercises: [] }] }
    setData((d) => ({ ...d, programs: [...d.programs, program] }))
    go('program', { programId: program.id })
  }

  const duplicate = (p) => {
    const copy = {
      ...p,
      id: uid(),
      name: `${p.name} (copia)`,
      days: p.days.map((day) => ({ ...day, id: uid(), exercises: day.exercises.map((e) => ({ ...e, id: uid() })) })),
    }
    setData((d) => ({ ...d, programs: [...d.programs, copy] }))
  }

  const sessions = (p) => data.history.filter((w) => w.programId === p.id).length

  return (
    <>
      <header className="page-header stacked">
        <h1>Programmi</h1>
        <div className="muted sub">Crea e modifica le tue schede</div>
      </header>
      <div className="page-actions">
        <button className="btn primary small" onClick={create}>
          <Plus size={16} strokeWidth={2.4} aria-hidden /> Nuovo
        </button>
        <button className="btn small" onClick={onImport}>
          <Download size={16} strokeWidth={2.2} aria-hidden /> Importa
        </button>
        {data.programs.length >= 2 && (
          <button className="btn small" onClick={() => go('compare')}>
            <ArrowLeftRight size={16} strokeWidth={2.2} aria-hidden /> Confronta
          </button>
        )}
      </div>

      {data.programs.length === 0 && (
        <div className="empty">
          <div className="big-emoji"><ClipboardList size={44} strokeWidth={2.2} aria-hidden /></div>
          <p className="muted">Nessun programma ancora. Creane uno per iniziare.</p>
          <button className="btn primary" onClick={create}>
            Crea programma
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
                    <span>giorni</span>
                  </div>
                  <div className="stat">
                    <b>{exCount}</b>
                    <span>esercizi</span>
                  </div>
                  <div className="stat">
                    <b>{sessions(p)}</b>
                    <span>sessioni</span>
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
                title="Duplica"
                onClick={() => duplicate(p)}
              >
                ⧉
              </button>
            </div>
            </SwipeRow>
          )
        })}
      </div>
      {data.programs.length > 0 && <p className="drag-hint">Scorri un programma a sinistra per eliminarlo</p>}

      {asking && (
        <ConfirmSheet
          title={`Eliminare "${asking.name || 'Programma'}"?`}
          message={`Il programma viene tolto dall'elenco.${
            sessions(asking) === 1 ? ' La sua sessione resta nello storico.' : sessions(asking) > 1 ? ` Le sue ${sessions(asking)} sessioni restano nello storico.` : ''
          }`}
          onConfirm={() => setData((d) => ({ ...d, programs: d.programs.filter((x) => x.id !== asking.id) }))}
          onClose={() => setAsking(null)}
        />
      )}
    </>
  )
}
