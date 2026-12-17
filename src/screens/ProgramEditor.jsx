import { useState } from 'react'
import { uid } from '../store.js'

const move = (arr, i, dir) => {
  const j = i + dir
  if (j < 0 || j >= arr.length) return arr
  const copy = [...arr]
  ;[copy[i], copy[j]] = [copy[j], copy[i]]
  return copy
}

export default function ProgramEditor({ data, setData, go, programId }) {
  const program = data.programs.find((p) => p.id === programId)
  const [openDay, setOpenDay] = useState(program?.days[0]?.id ?? null)

  if (!program) {
    return (
      <div className="empty">
        <p>Programma non trovato.</p>
        <button className="btn" onClick={() => go('programs')}>
          Torna ai programmi
        </button>
      </div>
    )
  }

  const update = (fn) =>
    setData((d) => ({ ...d, programs: d.programs.map((p) => (p.id === programId ? fn(p) : p)) }))
  const updateDay = (dayId, fn) =>
    update((p) => ({ ...p, days: p.days.map((day) => (day.id === dayId ? fn(day) : day)) }))
  const updateExercise = (dayId, exId, patch) =>
    updateDay(dayId, (day) => ({
      ...day,
      exercises: day.exercises.map((e) => (e.id === exId ? { ...e, ...patch } : e)),
    }))

  const addDay = () => {
    const day = { id: uid(), name: `Giorno ${program.days.length + 1}`, exercises: [] }
    update((p) => ({ ...p, days: [...p.days, day] }))
    setOpenDay(day.id)
  }
  const removeDay = (day) => {
    if (!confirm(`Eliminare "${day.name}" e i suoi esercizi?`)) return
    update((p) => ({ ...p, days: p.days.filter((d) => d.id !== day.id) }))
  }
  const addExercise = (dayId) =>
    updateDay(dayId, (day) => ({
      ...day,
      exercises: [...day.exercises, { id: uid(), name: '', sets: 3, reps: '10', rest: 90, notes: '' }],
    }))
  const removeExercise = (dayId, exId) =>
    updateDay(dayId, (day) => ({ ...day, exercises: day.exercises.filter((e) => e.id !== exId) }))

  const removeProgram = () => {
    if (!confirm(`Eliminare il programma "${program.name}"? Lo storico degli allenamenti resta.`)) return
    setData((d) => ({ ...d, programs: d.programs.filter((p) => p.id !== programId) }))
    go('programs')
  }

  return (
    <>
      <header className="page-header">
        <button className="back" onClick={() => go('programs')}>
          ‹ Programmi
        </button>
      </header>

      <input
        className="title-input"
        value={program.name}
        onChange={(e) => update((p) => ({ ...p, name: e.target.value }))}
        placeholder="Nome del programma"
      />

      <div className="list">
        {program.days.map((day, di) => {
          const open = openDay === day.id
          return (
            <section key={day.id} className={open ? 'card day open' : 'card day'}>
              <div className="day-head">
                <button className="day-toggle" onClick={() => setOpenDay(open ? null : day.id)}>
                  <span className="chev">{open ? '▾' : '▸'}</span>
                  <strong>{day.name || 'Senza nome'}</strong>
                  <span className="muted small"> · {day.exercises.length} esercizi</span>
                </button>
                <button
                  className="icon-btn"
                  title="Sposta su"
                  onClick={() => update((p) => ({ ...p, days: move(p.days, di, -1) }))}
                >
                  ↑
                </button>
                <button
                  className="icon-btn"
                  title="Sposta giù"
                  onClick={() => update((p) => ({ ...p, days: move(p.days, di, 1) }))}
                >
                  ↓
                </button>
              </div>

              {open && (
                <div className="day-body">
                  <label className="field">
                    <span>Nome del giorno</span>
                    <input value={day.name} onChange={(e) => updateDay(day.id, (d) => ({ ...d, name: e.target.value }))} />
                  </label>

                  {day.exercises.map((ex, ei) => (
                    <div key={ex.id} className="exercise-edit">
                      <div className="row">
                        <span className="num">{ei + 1}</span>
                        <input
                          className="grow"
                          value={ex.name}
                          placeholder="Nome esercizio"
                          autoFocus={!ex.name}
                          onChange={(e) => updateExercise(day.id, ex.id, { name: e.target.value })}
                        />
                      </div>
                      <div className="row fields-3">
                        <label className="mini">
                          <span>Serie</span>
                          <input
                            type="number"
                            inputMode="numeric"
                            min="1"
                            value={ex.sets}
                            onChange={(e) => updateExercise(day.id, ex.id, { sets: e.target.value })}
                          />
                        </label>
                        <label className="mini">
                          <span>Reps</span>
                          <input
                            value={ex.reps}
                            placeholder="es. 8-10"
                            onChange={(e) => updateExercise(day.id, ex.id, { reps: e.target.value })}
                          />
                        </label>
                        <label className="mini">
                          <span>Recupero (s)</span>
                          <input
                            type="number"
                            inputMode="numeric"
                            min="0"
                            step="15"
                            value={ex.rest}
                            onChange={(e) => updateExercise(day.id, ex.id, { rest: e.target.value })}
                          />
                        </label>
                      </div>
                      <input
                        value={ex.notes}
                        placeholder="Note (tecnica, tempo, RPE...)"
                        onChange={(e) => updateExercise(day.id, ex.id, { notes: e.target.value })}
                      />
                      <div className="row actions">
                        <button
                          className="icon-btn"
                          onClick={() => updateDay(day.id, (d) => ({ ...d, exercises: move(d.exercises, ei, -1) }))}
                        >
                          ↑
                        </button>
                        <button
                          className="icon-btn"
                          onClick={() => updateDay(day.id, (d) => ({ ...d, exercises: move(d.exercises, ei, 1) }))}
                        >
                          ↓
                        </button>
                        <button className="btn danger-text small" onClick={() => removeExercise(day.id, ex.id)}>
                          Rimuovi
                        </button>
                      </div>
                    </div>
                  ))}

                  <button className="btn" onClick={() => addExercise(day.id)}>
                    + Aggiungi esercizio
                  </button>
                  <button className="btn danger-text small" onClick={() => removeDay(day)}>
                    Elimina giorno
                  </button>
                </div>
              )}
            </section>
          )
        })}
      </div>

      <button className="btn wide" onClick={addDay}>
        + Aggiungi giorno
      </button>
      <button className="btn danger-text wide" onClick={removeProgram}>
        Elimina programma
      </button>
    </>
  )
}
