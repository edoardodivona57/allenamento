// Pause "dimenticate": se tra due serie passa molto più del recupero previsto
// (timer non partito, telefono in tasca, chiacchiere), quella pausa conta come il recupero
// massimo del programma invece che come il tempo reale. Vale per la durata dell'allenamento
// e per il recupero misurato nel report PDF.

// Recupero usato quando l'esercizio non ne ha uno nel programma
export const DEFAULT_REST = 180

// Una pausa è anomala se supera il doppio del recupero previsto e almeno 2 minuti in più
// (il tempo tra due spunte comprende anche l'esecuzione della serie e il cambio postazione).
export const isForgottenRest = (sec, planned) => planned > 0 && sec > planned * 2 && sec > planned + 120

// Recupero da usare al posto di una pausa anomala
export const cappedRest = (sec, planned) => (isForgottenRest(sec, planned) ? planned : sec)

// Recupero massimo previsto nell'allenamento
export const maxPlannedRest = (w) => {
  const m = Math.max(0, ...(w.exercises || []).map((e) => Number(e.rest) || 0))
  return m > 0 ? m : DEFAULT_REST
}

// Orari delle spunte (serie e drop), in ordine
const tickTimes = (w) =>
  (w.exercises || [])
    .flatMap((e) => (e.setsLog || []).flatMap((s) => (s.done ? [s.doneAt, ...(s.drops || []).filter((d) => d.done).map((d) => d.doneAt)] : [])))
    .filter(Boolean)
    .map((t) => new Date(t).getTime())
    .filter((t) => !isNaN(t))
    .sort((a, b) => a - b)

// Durata in millisecondi senza le pause dimenticate.
// Dall'inizio alla prima spunta conta tutto (riscaldamento); tra le spunte e dalla
// ultima spunta alla fine le pause anomale valgono il recupero massimo del programma.
// live = allenamento in corso: il tratto dopo l'ultima spunta conta per intero.
export function activeMs(w, to, live = false) {
  const start = new Date(w.startedAt).getTime()
  const end = new Date(to).getTime()
  if (isNaN(start) || isNaN(end)) return 0
  const ticks = tickTimes(w).filter((t) => t >= start && t <= end)
  if (!ticks.length) return Math.max(0, end - start)
  const cap = maxPlannedRest(w)
  const gap = (a, b) => cappedRest((b - a) / 1000, cap) * 1000
  let ms = ticks[0] - start
  for (let i = 1; i < ticks.length; i++) ms += gap(ticks[i - 1], ticks[i])
  const last = ticks[ticks.length - 1]
  ms += live ? end - last : gap(last, end)
  return Math.max(0, ms)
}
