import { tr } from '../i18n.js'
import { Link2, Plus, RotateCcw, Trash2, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { EXERCISE_LIBRARY, exName, canonName } from '../exercises.js'
import { addSet, removeSet, dropCount, dropStart, dropPct, isBackoff, backoffPct } from '../techniques.js'
import { Stepper, TechniqueBox, norm, mmss, REPS_QUICK, REST_QUICK, RIR_QUICK } from './ProgramEditor.jsx'

// Modifica di un esercizio SOLO per l'allenamento in corso (eccezione): il programma non cambia.
// La prima volta salviamo in ex.original come era da programma, così si può ripristinare
// e lo storico mostra cosa è stato cambiato.

const TECH = ['drops', 'dropOn', 'dropFrom', 'dropPct', 'backoff', 'backoffPct', 'backoffReps', 'superset']
const FIELDS = ['name', 'sets', 'reps', 'rest', 'rirTarget', 'notes', 'muscles', ...TECH]

// Tecnica in breve, per confrontare programma e oggi
export function techLabel(ex) {
  if (isBackoff(ex)) return tr('Backoff −{0}%', 'Backoff −{0}%', [backoffPct(ex)])
  const n = dropCount(ex)
  if (n) {
    const on = ex.dropOn === 'all' ? tr(' su tutte', ' on all sets') : ex.dropOn === 'from' ? tr(' dalla {0}ª', ' from set {0}', [Number(ex.dropFrom) || 2]) : ''
    return tr('Drop ×{0} −{1}%{2}', 'Drop ×{0} −{1}%{2}', [n, dropPct(ex), on])
  }
  return tr('Serie normali', 'Straight sets')
}

export const originalOf = (ex) => ex.original || Object.fromEntries(FIELDS.map((k) => [k, ex[k]]))

// Cosa è cambiato rispetto al programma (per le etichette)
export function changesOf(ex) {
  const o = ex.original
  if (!o) return []
  const out = []
  if (o.name !== ex.name) out.push({ k: 'name', text: tr('Al posto di {0}', 'Instead of {0}', [exName(o.name)]) })
  if (Number(o.sets) !== ex.setsLog.length) out.push({ k: 'sets', text: tr('Serie {0} → {1}', 'Sets {0} → {1}', [o.sets, ex.setsLog.length]) })
  if (String(o.reps ?? '') !== String(ex.reps ?? '')) out.push({ k: 'reps', text: tr('Reps {0} → {1}', 'Reps {0} → {1}', [o.reps || '–', ex.reps || '–']) })
  if (Number(o.rest) !== Number(ex.rest)) out.push({ k: 'rest', text: tr('Recupero {0} → {1}', 'Rest {0} → {1}', [mmss(Number(o.rest) || 0), mmss(Number(ex.rest) || 0)]) })
  if (String(o.rirTarget ?? '') !== String(ex.rirTarget ?? '')) out.push({ k: 'rir', text: tr('RIR {0} → {1}', 'RIR {0} → {1}', [o.rirTarget || '–', ex.rirTarget || '–']) })
  // (gli allenamenti modificati prima di questa versione non hanno salvato la tecnica originale)
  if ('drops' in o && techLabel(o) !== techLabel(ex)) out.push({ k: 'tech', text: `${techLabel(o)}\u00a0→\u00a0${techLabel(ex)}` })
  if ('superset' in o && !!o.superset !== !!ex.superset) out.push({ k: 'ss', text: ex.superset ? tr('In superset', 'In superset') : tr('Fuori dal superset', 'Out of the superset') })
  if ((o.notes || '') !== (ex.notes || '')) out.push({ k: 'notes', text: tr('Note cambiate', 'Notes changed') })
  return out
}

// Porta il numero di serie a n senza toccare quelle già fatte
function resize(ex, n) {
  let cur = { ...ex }
  while (cur.setsLog.length < n) cur = { ...cur, setsLog: addSet(cur) }
  while (cur.setsLog.length > Math.max(n, 1) && !cur.setsLog[cur.setsLog.length - 1].done) cur = { ...cur, setsLog: removeSet(cur) }
  return cur.setsLog
}

// Drop sulle serie non ancora fatte secondo la tecnica scelta (quelle fatte restano com'erano)
function fitDrops(ex, setsLog) {
  const n = dropCount(ex)
  const start = dropStart(ex, setsLog.length)
  return setsLog.map((s, i) => {
    if (s.done) return s
    const { drops, ...rest } = s
    if (!n || isBackoff(ex) || i < start) return rest
    if (drops?.length === n) return s
    return { ...rest, drops: Array.from({ length: n }, (_, k) => drops?.[k] || { weight: '', reps: '', done: false }) }
  })
}

const techOf = (e) => Object.fromEntries(TECH.map((k) => [k, e[k]]))

export function applyEdit(ex, edit) {
  if (ex.extra) return applyExtra(ex, edit)
  const original = originalOf(ex)
  const renamed = edit.name !== ex.name
  const tech = { ...ex, ...techOf(edit), drops: isBackoff(edit) ? 0 : dropCount(edit), superset: !!edit.superset }
  let setsLog = fitDrops(tech, resize(tech, edit.sets))
  // Esercizio sostituito: i pesi scritti (non ancora fatti) erano per l'altro esercizio
  if (renamed) setsLog = setsLog.map((s) => (s.done ? s : { ...s, weight: '' }))
  const next = {
    ...ex,
    name: edit.name,
    sets: setsLog.length,
    reps: edit.reps,
    rest: edit.rest,
    rirTarget: edit.rirTarget,
    notes: edit.notes,
    ...techOf(tech),
    // con un esercizio diverso i muscoli vengono dalla libreria (se c'è)
    muscles: edit.name === original.name ? original.muscles : undefined,
    setsLog,
    original,
  }
  return changesOf(next).length ? next : restore(next)
}

// Esercizio extra (aggiunto oggi): nessun "come da programma", si cambia e basta
function applyExtra(ex, edit) {
  const tech = { ...ex, ...techOf(edit), drops: isBackoff(edit) ? 0 : dropCount(edit), superset: !!edit.superset }
  let setsLog = fitDrops(tech, resize(tech, edit.sets))
  if (edit.name !== ex.name) setsLog = setsLog.map((s) => (s.done ? s : { ...s, weight: '' }))
  return { ...tech, name: edit.name, sets: setsLog.length, reps: edit.reps, rest: edit.rest, rirTarget: edit.rirTarget, notes: edit.notes, setsLog }
}

export function restore(ex) {
  if (!ex.original) return ex
  const o = ex.original
  const back = { ...ex, ...o, original: undefined }
  delete back.original
  const renamed = o.name !== ex.name
  let setsLog = fitDrops(back, resize(back, Number(o.sets) || 1))
  if (renamed) setsLog = setsLog.map((s) => (s.done ? s : { ...s, weight: '' }))
  return { ...back, setsLog }
}

// adding: true → foglio "Aggiungi esercizio" (esercizio extra, vuoto). onRemove: per togliere un extra
export default function SessionEditSheet({ ex, canSuperset, knownNames, onSave, onClose, adding, onRemove }) {
  const [ed, setEd] = useState({
    name: exName(ex.name),
    sets: ex.setsLog.length,
    reps: ex.reps ?? '',
    rest: Number(ex.rest) || 0,
    rirTarget: ex.rirTarget ?? '',
    notes: ex.notes || '',
    ...techOf(ex),
  })
  const set = (patch) => setEd((e) => ({ ...e, ...patch }))
  const minSets = Math.max(1, ex.setsLog.filter((s) => s.done).length)
  const names = useMemo(() => [...new Set((knownNames || EXERCISE_LIBRARY).map(exName))], [knownNames])

  const suggestions = useMemo(() => {
    const q = norm(ed.name)
    if (!q || ed.name === exName(ex.name)) return []
    const words = q.split(' ')
    return names
      .map((n) => ({ n, k: norm(n) }))
      .filter(({ k }) => k !== q && words.every((w) => (' ' + k).includes(' ' + w)))
      .sort((a, b) => (b.k.startsWith(q) - a.k.startsWith(q)) || a.k.length - b.k.length)
      .slice(0, 8)
      .map(({ n }) => n)
  }, [ed.name, ex.name, names])

  const original = ex.original
  const extra = !!ex.extra
  const canSave = !adding || canonName(ed.name).trim() !== ''
  const save = () => canSave && onSave(applyEdit(ex, { ...ed, name: canonName(ed.name) || ex.name }))

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        <div className="sheet-head">
          <div>
            <h2>{adding ? tr('Aggiungi esercizio', 'Add exercise') : extra ? tr('Esercizio extra', 'Extra exercise') : tr('Modifica solo per oggi', 'Edit for today only')}</h2>
            <span className="muted small">
              {extra
                ? tr('Solo per questo allenamento: il programma non cambia.', 'Only for this workout: the program doesn\'t change.')
                : tr('Il programma resta com\'è: la modifica vale per questo allenamento.', 'The program stays as it is: the change applies to this workout.')}
            </span>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label={tr("Chiudi", 'Close')}>
            <X size={20} strokeWidth={2.2} aria-hidden />
          </button>
        </div>

        <label className="field">
          <span>{tr('Esercizio', 'Exercise')}</span>
          <input value={ed.name} autoFocus={adding} placeholder={tr("Cerca un esercizio da usare oggi", 'Search an exercise to use today')} onChange={(e) => set({ name: e.target.value })} />
        </label>
        {original && original.name !== canonName(ed.name) && <span className="muted small once-from">{tr('Da programma:', 'From program:')} {exName(original.name)}</span>}
        {suggestions.length > 0 && (
          <div className="suggestions">
            {suggestions.map((n) => (
              <button key={n} className="suggestion" onClick={() => set({ name: n })}>
                {n}
              </button>
            ))}
          </div>
        )}

        <div className="stepper-grid">
          <div className="stepper-box">
            <span className="label">{tr('Serie', 'Sets')}</span>
            <Stepper value={ed.sets} min={minSets} onChange={(v) => set({ sets: v })} />
          </div>
          <div className="stepper-box">
            <span className="label">{tr('Reps', 'Reps')}</span>
            <div className="stepper">
              <input className="val" value={ed.reps} onChange={(e) => set({ reps: e.target.value })} placeholder="8" />
            </div>
          </div>
        </div>
        <div className="quick">
          {REPS_QUICK.map((r) => (
            <button key={r} className={String(ed.reps) === r ? 'on' : ''} onClick={() => set({ reps: r })}>
              {r}
            </button>
          ))}
        </div>

        <div className="stepper-box">
          <span className="label">{tr('Recupero', 'Rest')}</span>
          <Stepper value={ed.rest} step={15} onChange={(v) => set({ rest: v })} format={mmss} />
          <div className="quick">
            {REST_QUICK.map((r) => (
              <button key={r} className={ed.rest === r ? 'on' : ''} onClick={() => set({ rest: r })}>
                {mmss(r)}
              </button>
            ))}
          </div>
        </div>

        <div className="stepper-box">
          <span className="label">{tr('RIR target', 'Target RIR')}</span>
          <div className="quick">
            {RIR_QUICK.map((r) => (
              <button key={r} className={String(ed.rirTarget ?? '') === r ? 'on' : ''} onClick={() => set({ rirTarget: r })}>
                {r === '' ? tr('Nessuno', 'None') : r === '3' ? '3+' : r}
              </button>
            ))}
          </div>
        </div>

        <TechniqueBox ex={ed} set={set} />

        {canSuperset && (
          <div className="row spread superset-toggle">
            <span className="ic-label">
              <Link2 size={17} strokeWidth={2.2} aria-hidden /> {tr('In superset con l\'esercizio precedente', 'In superset with the previous exercise')}
            </span>
            <button className={`switch ${ed.superset ? 'on' : ''}`} onClick={() => set({ superset: !ed.superset })} aria-label={tr("Superset", 'Superset')}>
              <span />
            </button>
          </div>
        )}

        <label className="field">
          <span>{tr('Note di oggi', 'Today\'s notes')}</span>
          <input value={ed.notes} placeholder={tr("es. macchina occupata, uso i manubri", 'e.g. machine taken, using dumbbells')} onChange={(e) => set({ notes: e.target.value })} />
        </label>

        <div className={`sheet-actions ${original || onRemove ? 'stack' : ''}`}>
          {onRemove && (
            <button className="btn danger-text wide" onClick={onRemove}>
              <Trash2 size={16} strokeWidth={2.2} aria-hidden /> {tr('Togli dall\'allenamento', 'Remove from workout')}
            </button>
          )}
          {original && (
            <button
              className="btn wide"
              onClick={() => {
                onSave(restore(ex))
              }}
            >
              <RotateCcw size={16} strokeWidth={2.2} aria-hidden /> {tr('Come da programma', 'As programmed')}
            </button>
          )}
          <button className="btn primary wide" onClick={save} disabled={!canSave}>
            {adding ? (
              <>
                <Plus size={17} strokeWidth={2.4} aria-hidden /> {tr('Aggiungi all\'allenamento', 'Add to workout')}
              </>
            ) : extra ? (
              tr('Salva', 'Save')
            ) : (
              tr('Applica a oggi', 'Apply to today')
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
