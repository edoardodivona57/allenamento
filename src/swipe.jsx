import { tr } from './i18n.js'
import { useEffect, useRef, useState } from 'react'
import { Trash2 } from 'lucide-react'

// Scorri a sinistra per eliminare (stile iOS). Un trascinamento corto apre il tasto rosso "Elimina";
// uno lungo (oltre metà riga) chiede subito la conferma. La riga non elimina mai nulla da sola:
// onDelete deve aprire la richiesta di conferma.

const ACTION_W = 92
const DECIDE = 10 // px prima di capire se è uno swipe orizzontale o uno scroll

let closeOpenRow = null // una sola riga aperta alla volta

export function SwipeRow({ onDelete, disabled, label = tr('Elimina', 'Delete'), className = '', children }) {
  const [x, setX] = useState(0)
  const [moving, setMoving] = useState(false)
  const st = useRef(null)
  const wrap = useRef(null)
  const suppressClick = useRef(false)
  const disabledRef = useRef(disabled)
  disabledRef.current = disabled
  const openRef = useRef(false)

  const close = () => {
    openRef.current = false
    setX(0)
  }

  useEffect(() => {
    // Con lo swipe in corso blocca lo scroll verticale su iPhone
    const block = (e) => {
      if (st.current?.swiping && e.cancelable) e.preventDefault()
    }
    window.addEventListener('touchmove', block, { passive: false })
    return () => {
      window.removeEventListener('touchmove', block)
      if (closeOpenRow === close) closeOpenRow = null
    }
  }, [])

  useEffect(() => {
    if (disabled && x !== 0) close()
  }, [disabled])

  const finish = () => {
    const s = st.current
    if (!s) return
    window.removeEventListener('pointermove', s.onMove)
    window.removeEventListener('pointerup', s.onUp)
    window.removeEventListener('pointercancel', s.onCancel)
    st.current = null
    setMoving(false)
    if (!s.swiping) return
    suppressClick.current = true
    setTimeout(() => (suppressClick.current = false), 350)
    const width = wrap.current?.offsetWidth || 320
    if (s.x < -width * 0.5) {
      close()
      onDelete()
    } else if (s.x < -ACTION_W / 2) {
      openRef.current = true
      setX(-ACTION_W)
      if (closeOpenRow && closeOpenRow !== close) closeOpenRow()
      closeOpenRow = close
    } else close()
  }

  const onPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return
    if (closeOpenRow && closeOpenRow !== close) closeOpenRow()
    const s = { x0: e.clientX, y0: e.clientY, base: openRef.current ? -ACTION_W : 0, x: x, swiping: false, decided: false }
    s.onMove = (ev) => {
      if (disabledRef.current) return finish()
      const dx = ev.clientX - s.x0
      const dy = ev.clientY - s.y0
      if (!s.decided) {
        if (Math.abs(dx) < DECIDE && Math.abs(dy) < DECIDE) return
        s.decided = true
        s.swiping = Math.abs(dx) > Math.abs(dy)
        if (!s.swiping) return finish()
        setMoving(true)
      }
      let nx = Math.min(0, s.base + dx)
      const width = wrap.current?.offsetWidth || 320
      if (nx < -width) nx = -width
      s.x = nx
      setX(nx)
    }
    s.onUp = finish
    s.onCancel = () => {
      if (st.current?.swiping) st.current.x = st.current.base
      finish()
    }
    st.current = s
    window.addEventListener('pointermove', s.onMove)
    window.addEventListener('pointerup', s.onUp)
    window.addEventListener('pointercancel', s.onCancel)
  }

  const onClickCapture = (e) => {
    if (suppressClick.current) {
      e.stopPropagation()
      e.preventDefault()
    } else if (openRef.current) {
      // tocco sulla riga aperta: la richiude
      e.stopPropagation()
      e.preventDefault()
      close()
    }
  }

  const width = wrap.current?.offsetWidth || 320
  const full = x < -width * 0.5

  return (
    <div ref={wrap} className={`swipe-row ${className} ${x !== 0 ? 'open' : ''}`}>
      <button
        className={`swipe-action ${full ? 'full' : ''}`}
        style={{ width: Math.max(ACTION_W, -x) }}
        tabIndex={x === 0 ? -1 : 0}
        aria-hidden={x === 0}
        onClick={() => {
          close()
          onDelete()
        }}
      >
        <Trash2 size={20} strokeWidth={2.2} aria-hidden />
        <span>{label}</span>
      </button>
      <div
        className={`swipe-front ${moving ? 'moving' : ''}`}
        style={{ transform: x ? `translateX(${x}px)` : undefined }}
        onPointerDown={onPointerDown}
        onClickCapture={onClickCapture}
      >
        {children}
      </div>
    </div>
  )
}

// Richiesta di conferma come foglio dal basso, al posto del popup di sistema
export function ConfirmSheet({ title, message, confirmLabel = tr('Elimina', 'Delete'), icon: Icon = Trash2, tone = 'danger', onConfirm, onClose }) {
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className={`sheet confirm-sheet tone-${tone}`} role="alertdialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        <div className="confirm-ic"><Icon size={24} strokeWidth={2.1} aria-hidden /></div>
        <div className="confirm-text">
          <h2>{title}</h2>
          {message && <p className="muted">{message}</p>}
        </div>
        <div className="confirm-actions">
          <button
            className={`btn ${tone} wide`}
            onClick={() => {
              onConfirm()
              onClose()
            }}
          >
            {confirmLabel}
          </button>
          <button className="btn wide" onClick={onClose}>
            {tr('Annulla', 'Cancel')}
          </button>
        </div>
      </div>
    </div>
  )
}
