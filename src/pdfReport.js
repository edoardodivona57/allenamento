// Report PDF (Storico › Esporta in PDF): A4 vettoriale con jsPDF, caricato solo quando serve.
// Stile: fondo bianco, accento arancio-rosa, numeri Barlow Condensed, curve morbide.
import { tr, fmtDate, fmtNum, toW, toL, wUnit, lUnit } from './i18n.js'
import { muscleById, exName } from './exercises.js'
import { activeMs } from './restGaps.js'

const BASE = import.meta.env.BASE_URL
const C = {
  ink: [21, 23, 29], muted: [107, 113, 128], soft: [154, 160, 173], line: [231, 232, 236], grid: [236, 238, 241],
  bg2: [246, 246, 248], acc: [255, 122, 61], acc2: [255, 79, 123], mid: [255, 100, 92], ok: [31, 174, 122], okSoft: [226, 245, 238],
  dropBg: [255, 241, 234], grey: [201, 204, 212],
}
const PW = 210
const PH = 297
const M = 15 // margini laterali
const CW = PW - 2 * M
const TOP = 30 // dove inizia il contenuto sotto l'intestazione
const BOTTOM = PH - 20 // dove finisce il contenuto sopra il piè di pagina

const FONTS = [
  ['Jakarta-Regular.ttf', 'J'], ['Jakarta-SemiBold.ttf', 'JS'], ['Jakarta-ExtraBold.ttf', 'JX'],
  ['BarlowCondensed-SemiBold.ttf', 'BS'], ['BarlowCondensed-Bold.ttf', 'B'],
]
const b64 = (buf) => {
  let s = ''
  const a = new Uint8Array(buf)
  for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000))
  return btoa(s)
}
async function loadAssets() {
  const fonts = await Promise.all(FONTS.map(([f]) => fetch(`${BASE}fonts/${f}`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(f))))))
  const logo = await fetch(`${BASE}icon-192.png`)
    .then((r) => r.arrayBuffer())
    .then((b) => 'data:image/png;base64,' + b64(b))
    .catch(() => null)
  return { fonts: fonts.map(b64), logo }
}

// ---- formattazione ----
const n1 = (x, d = 1) => fmtNum(x, d)
const kg = (x, d = 1) => `${fmtNum(toW(x), d)} ${wUnit()}`
const mmss = (sec) => {
  const s = Math.round(sec)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
const sign = (x, f) => (x > 0 ? '+' : x < 0 ? '−' : '±') + f(Math.abs(x))
const dShort = (d) => fmtDate(d, { day: 'numeric', month: 'short' }).replace('.', '')
const dLong = (d) => fmtDate(d, { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', '')
const hm = (min) => {
  const m = Math.round(min)
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`
}

// Curva morbida monotona (Fritsch–Carlson): passa per tutti i punti senza "rimbalzi" oltre i valori reali
function curve(doc, pts) {
  const n = pts.length
  doc.moveTo(pts[0][0], pts[0][1])
  if (n === 2) return doc.lineTo(pts[1][0], pts[1][1])
  const dx = [], sl = []
  for (let i = 0; i < n - 1; i++) {
    dx[i] = pts[i + 1][0] - pts[i][0]
    sl[i] = dx[i] ? (pts[i + 1][1] - pts[i][1]) / dx[i] : 0
  }
  const m = pts.map((_, i) => (i === 0 ? sl[0] : i === n - 1 ? sl[n - 2] : sl[i - 1] * sl[i] <= 0 ? 0 : (sl[i - 1] + sl[i]) / 2))
  for (let i = 0; i < n - 1; i++) {
    if (!sl[i]) m[i] = m[i + 1] = 0
    else {
      const a = m[i] / sl[i], b = m[i + 1] / sl[i], h = a * a + b * b
      if (h > 9) {
        const t = 3 / Math.sqrt(h)
        m[i] = t * a * sl[i]
        m[i + 1] = t * b * sl[i]
      }
    }
  }
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], h = dx[i] / 3
    doc.curveTo(x0 + h, y0 + m[i] * h, x1 - h, y1 - m[i + 1] * h, x1, y1)
  }
}
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t))

class Report {
  constructor(jsPDF, assets) {
    const doc = (this.doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true }))
    FONTS.forEach(([f, id], i) => {
      doc.addFileToVFS(f, assets.fonts[i])
      doc.addFont(f, id, 'normal')
    })
    this.logo = assets.logo
    this.y = TOP
    this.pages = [] // titolo dell'intestazione di ogni pagina
  }
  // testo: o = { f, s (pt), c, a: left|right|center, cs (spaziatura) }
  t(str, x, y, o = {}) {
    const d = this.doc
    d.setFont(o.f || 'J', 'normal')
    d.setFontSize(o.s || 9)
    d.setTextColor(...(o.c || C.ink))
    d.text(String(str), x, y, { align: o.a || 'left', charSpace: o.cs || 0, baseline: 'alphabetic' })
  }
  w(str, f = 'J', s = 9, cs = 0) {
    this.doc.setFont(f, 'normal')
    this.doc.setFontSize(s)
    return this.doc.getTextWidth(String(str)) + cs * String(str).length
  }
  eyebrow(str, x, y, c = C.muted, a = 'left') {
    this.t(str.toUpperCase(), x, y, { f: 'JX', s: 6.3, c, cs: 0.35, a })
  }
  fit(str, f, s, max) {
    let out = String(str)
    if (this.w(out, f, s) <= max) return out
    while (out.length > 1 && this.w(out + '…', f, s) > max) out = out.slice(0, -1)
    return out.trimEnd() + '…'
  }
  rect(x, y, w, h, r, fill, stroke) {
    const d = this.doc
    if (fill) d.setFillColor(...fill)
    if (stroke) {
      d.setDrawColor(...stroke)
      d.setLineWidth(0.25)
    }
    d.roundedRect(x, y, w, h, r, r, fill && stroke ? 'FD' : fill ? 'F' : 'S')
  }
  hline(x1, x2, y, c = C.line, lw = 0.25) {
    this.doc.setDrawColor(...c)
    this.doc.setLineWidth(lw)
    this.doc.line(x1, y, x2, y)
  }
  gradBar(x, y, w, h) {
    const n = 24
    for (let i = 0; i < n; i++) {
      this.doc.setFillColor(...mix([255, 138, 61], C.acc2, i / (n - 1)))
      this.doc.rect(x + (w * i) / n, y, w / n + 0.05, h, 'F')
    }
  }
  newPage(title) {
    if (this.pages.length) this.doc.addPage()
    this.pages.push(title)
    this.y = TOP
  }
  ensure(h, title) {
    if (this.y + h > BOTTOM) this.newPage(title || this.pages[this.pages.length - 1])
  }
  // intestazione e piè di pagina su tutte le pagine, alla fine (servono i numeri di pagina)
  finish(period) {
    const d = this.doc
    const n = this.pages.length
    this.pages.forEach((title, i) => {
      d.setPage(i + 1)
      if (this.logo) d.addImage(this.logo, 'PNG', M, 13, 6.5, 6.5)
      this.t('Gym Bro', M + (this.logo ? 8.5 : 0), 17.8, { f: 'JX', s: 10.5 })
      this.t(title, PW - M, 15.6, { s: 7.3, c: C.muted, a: 'right' })
      this.t(period, PW - M, 19.2, { s: 7.3, c: C.muted, a: 'right' })
      this.hline(M, PW - M, 23.5)
      this.hline(M, PW - M, PH - 12.5)
      this.t(`Gym Bro · ${tr('Report di allenamento', 'Training report')} · ${period}`, M, PH - 8.5, { s: 6.6, c: C.soft })
      this.t(tr('Pagina {0} di {1}', 'Page {0} of {1}', [i + 1, n]), PW - M, PH - 8.5, { s: 6.6, c: C.soft, a: 'right' })
    })
  }
  sectionHead(title, note) {
    this.ensure(14)
    this.t(title, M, this.y + 4.5, { f: 'JX', s: 12 })
    if (note) this.t(this.fit(note, 'J', 7.2, CW - this.w(title, 'JX', 12) - 6), PW - M, this.y + 4.5, { s: 7.2, c: C.muted, a: 'right' })
    this.y += 8.5
  }
  bigTitle(eyebrow, title, sub) {
    this.eyebrow(eyebrow, M, this.y + 3)
    this.t(title, M, this.y + 12.5, { f: 'JX', s: 22 })
    if (sub) this.t(sub, M, this.y + 18.5, { s: 9, c: C.muted })
    this.y += sub ? 25 : 19
  }
  // Riquadro con titolo, sottotitolo e valore a destra; restituisce l'area interna per il grafico
  card(x, y, w, h, { title, sub, value, from }) {
    this.rect(x, y, w, h, 3, null, C.line)
    this.t(this.fit(title, 'JX', 9.3, w - 40), x + 4, y + 6.5, { f: 'JX', s: 9.3 })
    if (sub) this.t(this.fit(sub, 'J', 6.8, w - 40), x + 4, y + 10, { s: 6.8, c: C.muted })
    if (value) this.t(value, x + w - 4, y + 7.5, { f: 'B', s: 14, a: 'right' })
    if (from) {
      const parts = Array.isArray(from) ? from : [[from, C.muted]]
      let xx = x + w - 4
      for (let i = parts.length - 1; i >= 0; i--) {
        const [s, c] = parts[i]
        this.t(s, xx, y + 11, { s: 6.8, c, f: c === C.muted ? 'J' : 'JX', a: 'right' })
        xx -= this.w(s, c === C.muted ? 'J' : 'JX', 6.8)
      }
    }
    return { x: x + 3, y: y + 14, w: w - 6, h: h - 17 }
  }
  // Grafico: series [{ pts: [[i, v]], kind: main|dash|alt, dots }], n = numero di posizioni sull'asse x
  chart(box, { series = [], bars, n, labels, fmt = (v) => n1(v, 0), ymin, ymax, ref }) {
    const d = this.doc
    if (!bars && !series.some((s) => s.pts.length > 1)) {
      this.t(tr('Servono almeno 2 punti per il grafico', 'At least 2 points are needed for a chart'), box.x + box.w / 2, box.y + box.h / 2, { s: 7, c: C.soft, a: 'center' })
      return
    }
    const vals = series.flatMap((s) => s.pts.map((p) => p[1])).concat(bars ? bars.filter((v) => v != null) : [], ref ? [ref.v] : [])
    if (!vals.length) return
    let mn = ymin ?? Math.min(...vals)
    let mx = ymax ?? Math.max(...vals)
    const span = mx - mn || Math.abs(mx) || 1
    if (ymin == null) mn -= span * 0.15
    mx += span * 0.15
    const l = box.x, r = box.x + box.w - 9, t = box.y + 1, b = box.y + box.h - 4
    const X = (i) => (bars ? l + ((i + 0.5) * (r - l)) / n : l + (n === 1 ? (r - l) / 2 : (i * (r - l)) / (n - 1)))
    const Y = (v) => b - ((v - mn) / (mx - mn)) * (b - t)
    // linee guida
    for (let k = 0; k < 3; k++) {
      const v = mn + ((mx - mn) * (k + 0.5)) / 3
      this.hline(l, r, Y(v), C.grid, 0.2)
      this.t(fmt(v), r + 1.5, Y(v) + 0.9, { s: 5.6, c: C.soft })
    }
    if (ref) {
      d.setLineDashPattern([1.1, 0.9], 0)
      this.hline(l, r, Y(ref.v), C.soft, 0.3)
      d.setLineDashPattern([], 0)
      this.t(ref.label, l + 0.5, Y(ref.v) - 1, { s: 5.6, c: C.muted })
    }
    if (bars) {
      const bw = Math.min(6, ((r - l) / n) * 0.56)
      bars.forEach((v, i) => {
        if (!v) return
        const y = Y(v)
        const h = b - y
        d.setFillColor(...mix(C.acc, C.acc2, i / Math.max(1, n - 1)))
        d.roundedRect(X(i) - bw / 2, y, bw, h, Math.min(1.2, bw / 2, h / 2), Math.min(1.2, bw / 2, h / 2), 'F')
      })
    }
    for (const s of series) {
      const pts = s.pts.map(([i, v]) => [X(i), Y(v)])
      if (!pts.length) continue
      if (pts.length > 1) {
        if (s.kind === 'main' && s.area !== false) {
          d.saveGraphicsState()
          d.setGState(new d.GState({ opacity: 0.1 }))
          d.setFillColor(...C.mid)
          curve(d, pts)
          d.lineTo(pts[pts.length - 1][0], b)
          d.lineTo(pts[0][0], b)
          d.close()
          d.fill()
          d.restoreGraphicsState()
        }
        d.setDrawColor(...(s.kind === 'main' ? C.mid : s.kind === 'alt' ? C.ink : C.soft))
        d.setLineWidth(s.kind === 'main' ? 0.6 : 0.4)
        if (s.kind === 'dash') d.setLineDashPattern([1.1, 0.9], 0)
        curve(d, pts)
        d.stroke()
        d.setLineDashPattern([], 0)
      }
      if (s.dots && pts.length <= 20) {
        d.setFillColor(255, 255, 255)
        d.setDrawColor(...C.mid)
        d.setLineWidth(0.3)
        pts.forEach(([x, y]) => d.circle(x, y, 0.55, 'FD'))
      }
      if (s.kind !== 'dash') {
        const [x, y] = pts[pts.length - 1]
        d.setFillColor(...(s.kind === 'alt' ? C.ink : C.acc2))
        d.circle(x, y, 0.9, 'F')
      }
    }
    // etichette asse x (al massimo 6)
    const step = Math.ceil(n / 6)
    labels.forEach((lab, i) => {
      if (lab && (i % step === 0 || i === n - 1) && !(i !== n - 1 && n - 1 - i < step / 2 && i % step === 0 && i !== 0)) this.t(lab, X(i), box.y + box.h, { s: 5.6, c: C.soft, a: 'center' })
    })
  }
  // tabella semplice: cols [{ label, w, a, f, s, c }], rows di celle (stringa o { text, pill })
  table(cols, rows, { rowH = 7 } = {}) {
    this.ensure(8 + rowH * Math.min(rows.length, 3))
    let x = M
    const xs = cols.map((c) => {
      const s = x
      x += c.w
      return s
    })
    const head = () => {
      cols.forEach((c, i) => this.eyebrow(c.label, c.a === 'right' ? xs[i] + c.w - 2 : xs[i] + 2, this.y + 3, C.soft, c.a === 'right' ? 'right' : 'left'))
      this.y += 4.5
      this.hline(M, PW - M, this.y)
    }
    head()
    for (const row of rows) {
      if (this.y + rowH > BOTTOM) {
        this.newPage(this.pages[this.pages.length - 1])
        head()
      }
      const by = this.y + rowH / 2 + 1.3
      row.forEach((cell, i) => {
        const c = cols[i]
        const cx = c.a === 'right' ? xs[i] + c.w - 2 : xs[i] + 2
        if (cell && typeof cell === 'object' && cell.pill != null) {
          const tw = this.w(cell.pill, 'JX', 6.6) + 4
          const px = c.a === 'right' ? cx - tw : cx
          this.rect(px, by - 3.2, tw, 4.4, 2.2, cell.tone === 'ok' ? C.okSoft : cell.tone === 'bad' ? [255, 232, 238] : C.bg2)
          this.t(cell.pill, px + tw / 2, by - 0.1, { f: 'JX', s: 6.6, c: cell.tone === 'ok' ? C.ok : cell.tone === 'bad' ? C.acc2 : C.muted, a: 'center' })
        } else if (cell && typeof cell === 'object' && cell.sub != null) {
          this.t(this.fit(cell.text, 'JS', 8.3, c.w - 4), cx, by - 1.3, { f: 'JS', s: 8.3, a: c.a })
          this.t(this.fit(cell.sub, 'J', 6.5, c.w - 4), cx, by + 1.9, { s: 6.5, c: C.muted, a: c.a })
        } else if (cell != null) {
          this.t(this.fit(cell, c.f || 'J', c.s || 8.3, c.w - 4), cx, by, { f: c.f || 'J', s: c.s || 8.3, c: c.c || C.ink, a: c.a })
        }
      })
      this.y += rowH
      this.hline(M, PW - M, this.y)
    }
    this.y += 4
  }
  note(str) {
    this.ensure(6)
    const lines = this.doc.splitTextToSize(str, CW)
    this.doc.setFont('J', 'normal')
    lines.forEach((ln) => {
      this.t(ln, M, this.y + 3, { s: 7.3, c: C.muted })
      this.y += 3.8
    })
    this.y += 2
  }
}

const pct = (x) => `${fmtNum(Math.abs(x) * 100, Math.abs(x) < 0.1 ? 1 : 0)}%`

// ---------- sezioni ----------
function summary(R, rep, data, period) {
  const { time } = rep
  R.newPage(tr('Report di allenamento', 'Training report'))
  const weeks = Math.max(1, Math.round(rep.nWeeks))
  R.eyebrow(`${tr('Periodo', 'Period')} · ${weeks === 1 ? tr('1 settimana', '1 week') : tr('{0} settimane', '{0} weeks', [weeks])}`, M, R.y + 4)
  const [a, b] = period.split(' – ')
  R.t(`${a} – `, M, R.y + 16, { f: 'JX', s: 28 })
  R.t(b || '', M + R.w(`${a} – `, 'JX', 28), R.y + 16, { f: 'JX', s: 28, c: C.acc2 })
  const p = data.profile || {}
  const bits = []
  if (p.name) bits.push(p.name)
  if (p.birthDate) {
    const bd = new Date(p.birthDate)
    const now = new Date()
    let age = now.getFullYear() - bd.getFullYear()
    if (now < new Date(now.getFullYear(), bd.getMonth(), bd.getDate())) age--
    if (age > 0 && age < 120) bits.push(tr('{0} anni', '{0} years', [age]))
  }
  if (Number(p.height) > 0) bits.push(`${n1(toL(p.height), 0)} ${lUnit()}`)
  bits.push(rep.prog ? `${tr('Programma', 'Program')} ${rep.prog}` : rep.programs.length === 1 ? `${tr('Programma', 'Program')} ${rep.programs[0]}` : tr('Tutti i programmi', 'All programs'))
  R.t(R.fit(bits.join(' · '), 'J', 9.3, CW), M, R.y + 23, { s: 9.3, c: C.muted })
  R.gradBar(M, R.y + 27.5, 28, 1)
  R.y += 34

  // indicatori
  const wts = rep.body.weight
  const kpis = [
    [tr('Sedute', 'Sessions'), String(rep.sessions.length), '', tr('{0} a settimana', '{0} per week', [n1(rep.perWeek)])],
    [tr('Tempo in palestra', 'Time in the gym'), ...(() => {
      const m = Math.round(time.totalMin)
      return m >= 60 ? [`${Math.floor(m / 60)}`, `h ${String(m % 60).padStart(2, '0')}m`] : [String(m), 'min']
    })(), tr('{0} h a settimana', '{0} h per week', [n1(time.totalMin / 60 / rep.nWeeks)])],
    [tr('Durata media', 'Avg duration'), time.avgMin != null ? String(Math.round(time.avgMin)) : '–', time.avgMin != null ? 'min' : '',
      time.durEnds ? tr('{0} da inizio periodo', '{0} since start', [sign(Math.round(time.durEnds.last - time.durEnds.first), (x) => `${x} min`)]) : ''],
    [tr('Recupero tra serie', 'Rest between sets'), time.avgRest != null ? mmss(time.avgRest) : '–', '',
      time.restEnds ? tr('{0} da inizio periodo', '{0} since start', [sign(Math.round(time.restEnds.last - time.restEnds.first), (x) => `${x} s`)]) : time.avgRest == null ? tr('Spunta le serie', 'Tick your sets') : ''],
    wts.length
      ? [tr('Peso corporeo', 'Body weight'), n1(toW(wts[wts.length - 1].v)), wUnit(), wts.length > 1 ? tr('{0} nel periodo', '{0} in the period', [sign(toW(wts[wts.length - 1].v - wts[0].v), (x) => `${n1(x)} ${wUnit()}`)]) : dShort(wts[0].date)]
      : [tr('Serie fatte', 'Sets done'), String(rep.sessions.reduce((a, w) => a + w.exercises.reduce((b, e) => b + e.setsLog.filter((s) => s.done).length, 0), 0)), '', ''],
  ]
  const kw = (CW - 4 * 3) / 5
  kpis.forEach(([label, v, unit, d], i) => {
    const x = M + i * (kw + 3)
    R.rect(x, R.y, kw, 22, 3, C.bg2)
    const lab = R.doc.splitTextToSize(label.toUpperCase(), kw - 7)
    lab.slice(0, 2).forEach((ln, j) => R.t(ln, x + 3.5, R.y + 5.5 + j * 2.8, { f: 'JX', s: 6.1, c: C.muted, cs: 0.3 }))
    const vy = R.y + 15
    R.t(v, x + 3.5, vy, { f: 'B', s: 19 })
    if (unit) R.t(unit, x + 3.5 + R.w(v, 'B', 19) + 0.6, vy, { f: 'B', s: 9.5, c: C.muted })
    if (d) R.t(R.fit(d, 'J', 6.3, kw - 6), x + 3.5, R.y + 19.3, { s: 6.3, c: C.muted })
  })
  R.y += 29

  const labels = rep.weeks.map((w) => dShort(w))
  const n = rep.weeks.length
  const half = (CW - 5) / 2
  // tempo in palestra
  R.sectionHead(tr('Tempo in palestra', 'Time in the gym'), rep.byDay ? tr('Periodo breve: un punto per allenamento', 'Short period: one point per workout') : tr('Valori per settimana, da lunedì', 'Values per week, starting Monday'))
  const lastH = [...time.hours].reverse().find((h) => h > 0)
  let box = R.card(M, R.y, half, 44, { title: rep.byDay ? tr('Ore per giorno', 'Hours per day') : tr('Ore a settimana', 'Hours per week'), sub: rep.byDay ? tr('Giorni con allenamento', 'Days with a workout') : tr('Somma delle sedute', 'Sum of sessions'), value: lastH ? `${n1(lastH)} h` : '–', from: rep.byDay ? tr('ultimo allenamento', 'last workout') : tr('ultima settimana', 'last week') })
  R.chart(box, { bars: time.hours, n, labels, fmt: (v) => `${n1(v)} h`, ymin: 0 })
  const durPts = time.duration.map((v, i) => [i, v]).filter((p) => p[1] != null)
  box = R.card(M + half + 5, R.y, half, 44, {
    title: tr('Durata media seduta', 'Average session length'), sub: tr("Dall'inizio alla fine dell'allenamento", 'From start to end of the workout'),
    value: durPts.length ? `${Math.round(durPts[durPts.length - 1][1])} min` : '–',
    from: durPts.length > 1 ? tr('da {0} min', 'from {0} min', [Math.round(durPts[0][1])]) : '',
  })
  R.chart(box, { series: [{ pts: durPts, kind: 'main', dots: true }], n, labels, fmt: (v) => `${n1(v, 0)}'` })
  R.y += 50

  // recupero tra le serie
  R.sectionHead(tr('Tempo di recupero', 'Rest time'), tr("Pausa reale tra una serie e l'altra, dall'orario di spunta", 'Actual break between sets, from when you tick them'))
  if (time.avgRest == null) {
    R.note(tr('Nessuna pausa misurata nel periodo: il recupero si calcola dagli orari in cui spunti le serie durante l\'allenamento.', 'No rest measured in this period: rest is calculated from when you tick your sets during the workout.'))
  } else {
    const restPts = time.rest.map((v, i) => [i, v]).filter((p) => p[1] != null)
    const rows = time.restRows
    const h = Math.max(46, 20 + rows.length * 6.4)
    R.ensure(h + 2)
    box = R.card(M, R.y, half, h, {
      title: tr('Recupero medio tra le serie', 'Average rest between sets'), sub: rep.byDay ? tr('Media per allenamento, minuti:secondi', 'Average per workout, minutes:seconds') : tr('Media settimanale, minuti:secondi', 'Weekly average, minutes:seconds'),
      value: mmss(restPts[restPts.length - 1][1]), from: restPts.length > 1 ? tr('da {0}', 'from {0}', [mmss(restPts[0][1])]) : '',
    })
    R.chart(box, {
      series: [{ pts: restPts, kind: 'main', dots: true }], n, labels, fmt: (v) => mmss(v),
      ref: time.restPlanned ? { v: time.restPlanned, label: tr('previsto {0}', 'planned {0}', [mmss(time.restPlanned)]) } : null,
    })
    // previsto vs effettivo per esercizio
    const x0 = M + half + 5
    R.rect(x0, R.y, half, h, 3, null, C.line)
    R.t(tr('Previsto vs effettivo', 'Planned vs actual'), x0 + 4, R.y + 6.5, { f: 'JX', s: 9.3 })
    R.t(tr('Recupero impostato nella scheda e pausa reale', 'Rest set in the program and actual break'), x0 + 4, R.y + 10, { s: 6.8, c: C.muted })
    let yy = R.y + 15.5
    const cx = [x0 + 4, x0 + half - 38, x0 + half - 22, x0 + half - 4]
    R.eyebrow(tr('Esercizio', 'Exercise'), cx[0], yy, C.soft)
    R.eyebrow(tr('Previsto', 'Planned'), cx[1], yy, C.soft, 'right')
    R.eyebrow(tr('Effettivo', 'Actual'), cx[2], yy, C.soft, 'right')
    R.eyebrow(tr('Scarto', 'Diff.'), cx[3], yy, C.soft, 'right')
    yy += 1.5
    R.hline(x0 + 3, x0 + half - 3, yy)
    for (const r of rows) {
      const by = yy + 4.3
      R.t(R.fit(r.name, 'JS', 7.6, half - 48), cx[0], by, { f: 'JS', s: 7.6 })
      R.t(r.planned ? mmss(r.planned) : '–', cx[1], by, { f: 'B', s: 10, c: C.muted, a: 'right' })
      R.t(mmss(r.actual), cx[2], by, { f: 'B', s: 10, a: 'right' })
      if (r.planned) {
        const diff = Math.round(r.actual - r.planned)
        const s = sign(diff, (x) => `${x} s`)
        const tw = R.w(s, 'JX', 6.2) + 3.6
        const good = Math.abs(diff) <= 15
        R.rect(cx[3] - tw, by - 3, tw, 4, 2, good ? C.okSoft : C.bg2)
        R.t(s, cx[3] - tw / 2, by - 0.1, { f: 'JX', s: 6.2, c: good ? C.ok : C.muted, a: 'center' })
      }
      yy += 6.4
      R.hline(x0 + 3, x0 + half - 3, yy)
    }
    if (!rows.length) R.t(tr('Servono almeno 2 pause per esercizio.', 'At least 2 breaks per exercise are needed.'), cx[0], yy + 5, { s: 7, c: C.muted })
    R.y += h + 6
  }

  // riposo tra sedute dello stesso muscolo
  if (rep.muscleRest.length) {
    const rows = Math.ceil(rep.muscleRest.length / 5)
    R.ensure(14 + rows * 9.5 + 6)
    R.sectionHead(tr('Riposo tra sedute dello stesso muscolo', 'Rest between sessions for the same muscle'), tr('Giorni medi tra due allenamenti', 'Average days between two workouts'))
    const tw = (CW - 4 * 2.5) / 5
    rep.muscleRest.forEach((m, i) => {
      const x = M + (i % 5) * (tw + 2.5)
      const y = R.y + Math.floor(i / 5) * 9.5
      R.rect(x, y, tw, 7.5, 2.2, C.bg2)
      R.doc.setFillColor(...(m.days < 2 ? C.acc : m.days <= 4 ? C.ok : C.grey))
      R.doc.circle(x + 3.2, y + 3.75, 0.9, 'F')
      R.t(R.fit(muscleById[m.id]?.label || m.id, 'JS', 7.3, tw - 16), x + 5.3, y + 4.9, { f: 'JS', s: 7.3 })
      const gd = tr('g', 'd')
      R.t(gd, x + tw - 2.5, y + 4.9, { s: 6.3, c: C.muted, a: 'right' })
      R.t(n1(m.days), x + tw - 2.5 - R.w(gd, 'J', 6.3) - 0.6, y + 5.1, { f: 'B', s: 10.5, a: 'right' })
    })
    R.y += rows * 9.5 + 1
    let lx = M
    for (const [c, s] of [[C.acc, tr('Meno di 2 giorni', 'Under 2 days')], [C.ok, tr('2–4 giorni', '2–4 days')], [C.grey, tr('Oltre 4 giorni', 'Over 4 days')]]) {
      R.doc.setFillColor(...c)
      R.doc.circle(lx + 1, R.y + 2, 0.9, 'F')
      R.t(s, lx + 3, R.y + 2.9, { s: 6.6, c: C.muted })
      lx += R.w(s, 'J', 6.6) + 9
    }
    R.y += 7
  }
}

function loads(R, rep, num) {
  const L = rep.loads
  R.newPage(tr('Carichi per esercizio', 'Loads by exercise'))
  R.bigTitle(tr('Sezione {0}', 'Section {0}', [num]), tr('Carichi per esercizio', 'Loads by exercise'), rep.byDay ? tr('Carico della serie migliore di ogni allenamento · tratteggiata la forza stimata (e1RM)', 'Load of the best set in each workout · dashed: estimated strength (e1RM)') : tr('Carico della serie migliore di ogni settimana · tratteggiata la forza stimata (e1RM)', 'Load of the best set each week · dashed: estimated strength (e1RM)'))
  if (!L.total) {
    R.note(tr('Nessuna serie con peso registrata nel periodo.', 'No weighted sets logged in this period.'))
    return
  }
  const labels = rep.weeks.map((w) => dShort(w))
  const n = rep.weeks.length
  const half = (CW - 5) / 2
  L.charted.forEach((x, i) => {
    if (i % 2 === 0) R.ensure(48)
    const bx = i % 2 === 0 ? M : M + half + 5
    const ch = x.change
    const box = R.card(bx, R.y, half, 44, {
      title: x.name,
      sub: x.muscles.map((m) => muscleById[m]?.label).filter(Boolean).slice(0, 2).join(', ') + ` · ${tr('{0} serie', '{0} sets', [x.sets])}`,
      value: `${n1(toW(x.last.w))} ${wUnit()}`,
      from: [[`${tr('da {0}', 'from {0}', [`${n1(toW(x.first.w))} ${wUnit()}`])}${ch ? ' · ' : ''}`, C.muted], ...(ch ? [[sign(ch, pct), ch > 0 ? C.ok : C.acc2]] : [])],
    })
    const e1 = x.pts.filter((p) => p.e1 > 0).map((p) => [p.i, toW(p.e1)])
    R.chart(box, { series: [{ pts: e1, kind: 'dash' }, { pts: x.pts.map((p) => [p.i, toW(p.w)]), kind: 'main', dots: true }], n, labels, fmt: (v) => n1(v, 0) })
    if (i % 2 === 1 || i === L.charted.length - 1) R.y += 48
  })
  if (L.others.length) {
    R.y += 1
    R.sectionHead(L.charted.length ? tr('Altri esercizi', 'Other exercises') : tr('Esercizi', 'Exercises'), rep.byDay ? tr('Serie migliore, primo e ultimo allenamento · {0} · e1RM con la formula di Epley', 'Best set, first and last workout · {0} · e1RM by the Epley formula', [wUnit()]) : tr('Serie migliore, prima e ultima settimana · {0} · e1RM con la formula di Epley', 'Best set, first and last week · {0} · e1RM by the Epley formula', [wUnit()]))
    const sw = (p) => `${n1(toW(p.w))} × ${p.r}`
    R.table(
      [
        { label: tr('Esercizio', 'Exercise'), w: 70, f: 'JS' },
        { label: tr('Inizio', 'Start'), w: 30, a: 'right', f: 'B', s: 11, c: C.muted },
        { label: tr('Fine', 'End'), w: 30, a: 'right', f: 'B', s: 11 },
        { label: 'e1RM', w: 25, a: 'right', f: 'B', s: 11 },
        { label: tr('Variazione', 'Change'), w: CW - 155, a: 'right' },
      ],
      L.others.map((x) => [
        x.name,
        x.pts.length > 1 ? sw(x.first) : '–',
        sw(x.last),
        x.e1Last ? n1(toW(x.e1Last)) : '–',
        x.pts.length > 1 && x.change != null ? { pill: sign(x.change, pct), tone: x.change > 0 ? 'ok' : x.change < 0 ? 'bad' : '' } : { pill: rep.byDay ? tr('1 volta', 'once') : tr('1 settimana', '1 week') },
      ])
    )
  }
}

const MLABEL = () => ({
  waist: tr('Vita', 'Waist'), chest: tr('Petto', 'Chest'), armR: tr('Braccio dx', 'Right arm'), armL: tr('Braccio sx', 'Left arm'),
  thighR: tr('Coscia dx', 'Right thigh'), thighL: tr('Coscia sx', 'Left thigh'), hips: tr('Fianchi', 'Hips'), shoulders: tr('Spalle', 'Shoulders'),
  calf: tr('Polpaccio', 'Calf'), neck: tr('Collo', 'Neck'), forearm: tr('Avambraccio', 'Forearm'),
})

function body(R, rep, num) {
  const B = rep.body
  R.newPage(tr('Misure corporee', 'Body measurements'))
  R.bigTitle(tr('Sezione {0}', 'Section {0}', [num]), tr('Misure corporee', 'Body measurements'), B.count === 1 ? tr('1 misurazione, dal Profilo', '1 measurement, from your Profile') : tr('{0} misurazioni, dal Profilo', '{0} measurements, from your Profile', [B.count]))
  if (!B.count) {
    R.note(tr('Nessuna misura registrata nel periodo. Le misure si aggiungono dal Profilo.', 'No measurements logged in this period. Add them from your Profile.'))
    return
  }
  const xOf = (pts) => {
    const t0 = new Date(pts[0].date).getTime()
    const t1 = new Date(pts[pts.length - 1].date).getTime()
    return { n: 101, X: (d) => (t1 === t0 ? 50 : ((new Date(d).getTime() - t0) / (t1 - t0)) * 100) }
  }
  const labelsFor = (pts, X, max) => {
    const out = Array(101).fill('')
    const step = Math.max(1, Math.ceil(pts.length / max))
    pts.forEach((p, i) => {
      if (i % step === 0 || i === pts.length - 1) out[Math.round(X(p.date))] = dShort(p.date)
    })
    return out
  }
  // le etichette sono già filtrate: il grafico mostra tutte quelle non vuote
  const chartDates = (box, pts, conv, d, max, ref) => {
    const { n, X } = xOf(pts)
    const labels = labelsFor(pts, X, max)
    R.chart(box, { series: [{ pts: pts.map((p) => [X(p.date), conv(p.v)]), kind: 'main', dots: true }], n, labels: labels.map(() => ''), fmt: (v) => n1(v, d), ref })
    labels.forEach((lab, i) => lab && R.t(lab, box.x + ((box.w - 9) * i) / (n - 1), box.y + box.h, { s: 5.6, c: C.soft, a: 'center' }))
  }
  if (B.weight.length) {
    const w = B.weight
    const first = w[0].v
    const last = w[w.length - 1].v
    const days = (new Date(w[w.length - 1].date) - new Date(w[0].date)) / 86400000
    const mean = w.reduce((a, p) => a + p.v, 0) / w.length
    const box = R.card(M, R.y, CW, 58, {
      title: tr('Peso corporeo', 'Body weight'), sub: w.length > 1 ? tr('{0} · tratteggiata la media del periodo', '{0} · dashed: average of the period', [wUnit()]) : wUnit(),
      value: kg(last),
      from: w.length > 1 ? `${tr('da {0}', 'from {0}', [kg(first)])} · ${sign(toW(last - first), (x) => `${n1(x)} ${wUnit()}`)}${days >= 14 ? ` (${sign(toW(((last - first) / days) * 7), (x) => n1(x, 2))} ${wUnit()} ${tr('a settimana', 'per week')})` : ''}` : dShort(w[0].date),
    })
    if (w.length > 1) chartDates(box, w, toW, 1, 8, { v: toW(mean), label: tr('media {0}', 'average {0}', [n1(toW(mean))]) })
    R.y += 64
  }
  const L = MLABEL()
  const half = (CW - 5) / 2
  B.circ.forEach((s, i) => {
    if (i % 2 === 0) R.ensure(42)
    const bx = i % 2 === 0 ? M : M + half + 5
    const pts = s.pts
    const first = pts[0].v
    const last = pts[pts.length - 1].v
    const diff = toL(last) - toL(first)
    const good = s.id === 'waist' || s.id === 'hips' ? diff <= 0 : diff >= 0
    const box = R.card(bx, R.y, half, 38, {
      title: L[s.id], sub: lUnit(), value: `${n1(toL(last))} ${lUnit()}`,
      from: [[`${tr('da {0}', 'from {0}', [n1(toL(first))])} · `, C.muted], [sign(diff, (x) => n1(x)), diff === 0 ? C.muted : good ? C.ok : C.acc2]],
    })
    chartDates(box, pts, toL, 1, 5)
    if (i % 2 === 1 || i === B.circ.length - 1) R.y += 43
  })
  const I = B.idx
  const rows = []
  const read = {
    bmi: (v) => (v < 18.5 ? tr('Sottopeso', 'Underweight') : v < 25 ? tr('Normale', 'Normal') : v < 30 ? tr('Alto', 'High') : tr('Molto alto', 'Very high')),
    ffmi: (v) => {
      const k = rep.sex === 'F' ? 3 : 0
      return v < 18 - k ? tr('Basso', 'Low') : v < 20 - k ? tr('Nella media', 'Average') : v < 22 - k ? tr('Buono', 'Good') : v < 25 - k ? tr('Molto alto', 'Very high') : tr('Eccezionale', 'Exceptional')
    },
    whr: (v) => (v < 0.4 ? tr('Molto basso', 'Very low') : v < 0.5 ? tr('Sano (sotto 0,5)', 'Healthy (under 0.5)') : v < 0.6 ? tr('Alto', 'High') : tr('Molto alto', 'Very high')),
    bodyFat: () => '',
  }
  const names = { bmi: 'BMI', ffmi: 'FFMI', whr: tr('Rapporto vita / altezza', 'Waist / height ratio'), bodyFat: tr('Massa grassa', 'Body fat') }
  for (const id of ['bodyFat', 'bmi', 'ffmi', 'whr']) {
    const x = I[id]
    if (!x) continue
    const d = id === 'whr' ? 2 : 1
    const u = id === 'bodyFat' ? '%' : ''
    const diff = x.last.v - x.first.v
    const same = x.first.date === x.last.date
    rows.push([names[id], same ? '–' : n1(x.first.v, d) + u, n1(x.last.v, d) + u, same ? null : { pill: sign(diff, (v) => n1(v, d)), tone: '' }, read[id](x.last.v)])
  }
  if (rows.length) {
    R.y += 1
    R.sectionHead(tr('Indici', 'Indices'), tr('Calcolati da peso, altezza e misure', 'Calculated from weight, height and measurements'))
    R.table(
      [
        { label: tr('Indice', 'Index'), w: 62, f: 'JS' },
        { label: tr('Inizio', 'Start'), w: 25, a: 'right', f: 'B', s: 11, c: C.muted },
        { label: tr('Fine', 'End'), w: 25, a: 'right', f: 'B', s: 11 },
        { label: tr('Variazione', 'Change'), w: 26, a: 'right' },
        { label: tr('Lettura', 'Reading'), w: CW - 138, c: C.muted, s: 7.5 },
      ],
      rows
    )
  }
}

function diary(R, rep, num) {
  R.newPage(tr('Diario delle sedute', 'Session log'))
  R.bigTitle(tr('Sezione {0}', 'Section {0}', [num]), tr('Diario delle sedute', 'Session log'), tr('{0} sedute, dalla più recente · RIR = ripetizioni in riserva', '{0} sessions, most recent first · RIR = reps in reserve', [rep.sessions.length]))
  const colEx = 52
  const colFb = 24
  const setsW = CW - 8 - colEx - colFb
  for (const w of rep.sessions.slice().reverse()) {
    // misura le righe (le serie vanno a capo)
    const exs = w.exercises
      .map((e) => {
        const sets = e.setsLog.filter((s) => s.done || String(s.reps ?? '') !== '').map((s) => {
          const chips = [{ t: Number(s.weight) > 0 ? `${n1(toW(s.weight))} × ${s.reps || '–'}` : tr('{0} rip.', '{0} reps', [s.reps || '–']), rir: s.rir != null ? `RIR ${s.rir === 3 ? '3+' : s.rir}` : '' }]
          for (const d of s.drops || []) if (d.done) chips.push({ t: `${n1(toW(d.weight))} × ${d.reps ?? '–'}`, drop: true })
          return chips
        }).flat()
        let lines = 1
        let x = 0
        for (const c of sets) {
          const cw = R.w(c.t, 'B', 8.6) + (c.rir ? R.w(c.rir, 'JX', 5) + 1 : 0) + 3.6
          if (x + cw > setsW && x > 0) {
            lines++
            x = 0
          }
          c.cw = cw
          x += cw + 1.2
        }
        const note = [e.comment].filter(Boolean).join(' ')
        return { e, sets, lines, note, h: Math.max(lines * 5.2, note ? 8.4 : 5.2) + 1.6 }
      })
      .filter((x) => x.sets.length)
    if (!exs.length) continue
    const h = 18 + exs.reduce((a, x) => a + x.h, 0) + 2
    R.ensure(Math.min(h, BOTTOM - TOP))
    const y0 = R.y
    R.rect(M, y0, CW, h, 3, null, C.line)
    const d = new Date(w.startedAt)
    R.rect(M + 4, y0 + 3.5, 10, 10, 2.5, C.ink)
    R.t(fmtDate(d, { weekday: 'short' }).replace('.', '').toUpperCase(), M + 9, y0 + 6.7, { f: 'JX', s: 4.8, c: [255, 180, 143], a: 'center' })
    R.t(String(d.getDate()), M + 9, y0 + 11.8, { f: 'B', s: 12, c: [255, 255, 255], a: 'center' })
    R.t(R.fit(w.dayName || '', 'JX', 10, 90), M + 17, y0 + 8, { f: 'JX', s: 10 })
    R.t(R.fit(`${w.programName || ''} · ${fmtDate(d, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`, 'J', 6.8, 90), M + 17, y0 + 11.8, { s: 6.8, c: C.muted })
    const done = w.exercises.reduce((a, e) => a + e.setsLog.filter((s) => s.done).length, 0)
    const tags = [[tr('Durata', 'Duration'), hm(activeMs(w, w.finishedAt || w.startedAt) / 60000)], [tr('Serie', 'Sets'), String(done)]]
    let tx = PW - M - 4
    for (const [k, v] of tags.reverse()) {
      R.t(v, tx, y0 + 11.5, { f: 'B', s: 11, a: 'right' })
      R.t(k, tx, y0 + 6.5, { s: 6.6, c: C.muted, a: 'right' })
      tx -= Math.max(R.w(v, 'B', 11), R.w(k, 'J', 6.6)) + 6
    }
    let y = y0 + 17
    R.hline(M + 3, PW - M - 3, y)
    for (const x of exs) {
      R.t(R.fit(exName((x.e.name || '').trim()), 'JS', 7.8, colEx - 2), M + 4, y + 4.3, { f: 'JS', s: 7.8 })
      if (x.note) R.t(R.fit(x.note, 'J', 6.3, colEx - 2), M + 4, y + 7.6, { s: 6.3, c: C.muted })
      let cx = M + 4 + colEx
      let cy = y + 1
      for (const c of x.sets) {
        if (cx + c.cw > M + 4 + colEx + setsW && cx > M + 4 + colEx) {
          cx = M + 4 + colEx
          cy += 5.2
        }
        R.rect(cx, cy, c.cw, 4.3, 1.2, c.drop ? C.dropBg : C.bg2)
        R.t(c.t, cx + 1.8, cy + 3.25, { f: 'B', s: 8.6 })
        if (c.rir) R.t(c.rir, cx + 1.8 + R.w(c.t, 'B', 8.6) + 0.8, cy + 2.2, { f: 'JX', s: 5, c: C.acc })
        cx += c.cw + 1.2
      }
      const fb = x.e.weightFeedback
      if (fb) {
        const map = { light: [tr('Aumenta', 'Increase'), C.ok], ok: [tr('Mantieni', 'Keep'), C.muted], heavy: [tr('Diminuisci', 'Decrease'), C.acc2] }
        const m = map[fb]
        if (m) R.t(m[0], PW - M - 4, y + 4.3, { f: 'JS', s: 6.8, c: m[1], a: 'right' })
      }
      y += x.h
      R.hline(M + 3, PW - M - 3, y)
    }
    R.y = y0 + h + 4
  }
}

function program(R, data, rep, num) {
  const progs = (data.programs || []).filter((p) => (rep.prog ? p.name === rep.prog : rep.programs.includes(p.name)))
  if (!progs.length) return
  R.newPage(tr('Scheda del programma', 'Program'))
  R.bigTitle(tr('Sezione {0}', 'Section {0}', [num]), tr('Scheda del programma', 'Program'), progs.map((p) => p.name).join(' · '))
  for (const p of progs) {
    for (const day of p.days || []) {
      R.ensure(20)
      R.t(`${progs.length > 1 ? p.name + ' · ' : ''}${day.name}`, M, R.y + 4, { f: 'JX', s: 10.5 })
      R.y += 7
      R.table(
        [
          { label: tr('Esercizio', 'Exercise'), w: 80, f: 'JS' },
          { label: tr('Serie', 'Sets'), w: 20, a: 'right', f: 'B', s: 11 },
          { label: tr('Ripetizioni', 'Reps'), w: 28, a: 'right', f: 'B', s: 11 },
          { label: tr('Recupero', 'Rest'), w: 24, a: 'right', f: 'B', s: 11 },
          { label: 'RIR', w: CW - 152, a: 'right', f: 'B', s: 11 },
        ],
        (day.exercises || []).map((e) => [exName(e.name), String(e.sets ?? ''), String(e.reps ?? ''), e.rest ? mmss(e.rest) : '–', e.rir !== '' && e.rir != null ? String(e.rir) : '–']),
        { rowH: 6.5 }
      )
    }
  }
}

// sections: { time, loads, body, diary, program }
export async function makeReportPdf(data, rep, sections) {
  const [{ jsPDF }, assets] = await Promise.all([import('jspdf'), loadAssets()])
  const R = new Report(jsPDF, assets)
  rep.sex = data.profile?.sex
  const period = `${dLong(rep.from)} – ${dLong(new Date(rep.to - 1))}`
  const short = `${dShort(rep.from)} – ${dLong(new Date(rep.to - 1))}`
  let num = 1
  if (sections.time) {
    summary(R, rep, data, short)
    num++
  }
  if (sections.loads) loads(R, rep, num++)
  if (sections.body && rep.body.count) body(R, rep, num++)
  if (sections.diary) diary(R, rep, num++)
  if (sections.program) program(R, data, rep, num++)
  if (!R.pages.length) return null
  R.finish(period)
  R.doc.setProperties({ title: `Gym Bro · ${tr('Report di allenamento', 'Training report')} · ${period}`, creator: 'Gym Bro' })
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const name = `gym-bro-report-${ymd(rep.from)}_${ymd(new Date(rep.to - 1))}.pdf`
  return new File([R.doc.output('blob')], name, { type: 'application/pdf' })
}
