import { ArrowLeftRight, ClipboardList, Download, Plus } from 'lucide-react'
import { uid } from '../store.js'

export default function Programs({ data, setData, go, onImport }) {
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
      <header className="page-header">
        <div>
          <h1>Programmi</h1>
          <div className="muted small sub">Crea e modifica le tue schede</div>
        </div>
        <div className="row">
          <button className="btn small" onClick={onImport}>
            <Download size={16} strokeWidth={2.2} aria-hidden /> Importa
          </button>
          {data.programs.length >= 2 && (
            <button className="btn small" onClick={() => go('compare')}>
              <ArrowLeftRight size={16} strokeWidth={2.2} aria-hidden />
            </button>
          )}
          <button className="btn primary small" onClick={create}>
            <Plus size={16} strokeWidth={2.2} aria-hidden /> Nuovo
          </button>
        </div>
      </header>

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
            <div key={p.id} className="card program-card">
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
          )
        })}
      </div>
    </>
  )
}
