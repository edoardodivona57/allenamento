import { uid } from '../store.js'

export default function Programs({ data, setData, go }) {
  const create = () => {
    const program = { id: uid(), name: 'Nuovo programma', days: [{ id: uid(), name: 'Giorno 1', exercises: [] }] }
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

  return (
    <>
      <header className="page-header">
        <h1>Programmi</h1>
        <button className="btn primary small" onClick={create}>
          + Nuovo
        </button>
      </header>

      {data.programs.length === 0 && <p className="muted">Crea un programma per iniziare.</p>}

      <div className="list">
        {data.programs.map((p) => {
          const exCount = p.days.reduce((n, d) => n + d.exercises.length, 0)
          return (
            <div key={p.id} className="card program-card">
              <button className="card-main" onClick={() => go('program', { programId: p.id })}>
                <strong>{p.name}</strong>
                <div className="muted small">
                  {p.days.length} giorni · {exCount} esercizi
                </div>
              </button>
              <button className="icon-btn" title="Duplica" onClick={() => duplicate(p)}>
                ⧉
              </button>
            </div>
          )
        })}
      </div>
    </>
  )
}
